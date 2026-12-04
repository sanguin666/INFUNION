import { ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RememberedPerson } from './entities/remembered-person.entity.js';
import { RemembranceMessage } from './entities/remembrance-message.entity.js';
import { CreateRememberedPersonDto, UpdateRememberedPersonDto } from './dto/remembrance.dto.js';
import { PoisService } from '../pois/pois.service.js';
import { UsersService } from '../users/users.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ActiveModule } from '../active-modules/entities/active-module.entity.js';
import { ModuleType } from '../common/enums/module-type.enum.js';
import { ModuleStatus } from '../common/enums/module-status.enum.js';
import { moduleFitsPlace } from '../active-modules/module-places.js';
import { dayKey, isTimeZone, localTime } from '../events/occurrences.js';
import { runExclusive } from '../common/locks/run-exclusive.js';
import { text } from '../notifications/texts.js';

const SWEEP_MS = 10 * 60 * 1000;
// Anniversaries go out in the morning, not at midnight.
const REMIND_FROM_HOUR = 9;

export type RememberedPersonView = {
  id: string;
  name: string;
  bornOn: string | null;
  diedOn: string;
  photoUrl: string | null;
  text: string | null;
  messagesOpen: boolean;
  anniversaryReminder: boolean;
  messageCount: number;
};

export type RemembranceMessageView = {
  id: string;
  authorName: string | null;
  body: string;
  createdAt: Date;
  mine: boolean;
};

/** Whether `today` (YYYY-MM-DD) is an anniversary of `diedOn`, a year or more on. 29 Feb falls on 28 Feb. */
export function isAnniversary(diedOn: string, today: string): boolean {
  const [dy, dm, dd] = diedOn.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  if (ty <= dy) return false;
  if (dm !== tm) return false;
  if (dd === td) return true;
  const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return dm === 2 && dd === 29 && td === 28 && !leap(ty);
}

/** In memory (Seb, 3 Dec 2026). See RememberedPerson. */
@Injectable()
export class RemembranceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemembranceService.name);
  private sweep?: NodeJS.Timeout;

  constructor(
    @InjectRepository(RememberedPerson)
    private readonly people: Repository<RememberedPerson>,
    @InjectRepository(RemembranceMessage)
    private readonly messages: Repository<RemembranceMessage>,
    @InjectRepository(ActiveModule)
    private readonly modules: Repository<ActiveModule>,
    private readonly pois: PoisService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config.get<string>('NODE_ENV') === 'test') return;
    this.sweep = setInterval(() => {
      runExclusive(this.people.manager.connection, 'remembrance-anniversaries', () => this.sendAnniversaries()).catch(
        (error: Error) => this.logger.error(`Anniversary reminders failed: ${error.message}`),
      );
    }, SWEEP_MS);
  }

  onModuleDestroy(): void {
    if (this.sweep) clearInterval(this.sweep);
  }

  async list(poiId: string): Promise<RememberedPersonView[]> {
    const people = await this.people.find({ where: { poi: { id: poiId } }, order: { diedOn: 'DESC', name: 'ASC' } });
    const counts = await this.countMessages(people.map((p) => p.id));
    return people.map((p) => this.view(p, counts.get(p.id) ?? 0));
  }

  async findOne(poiId: string, id: string, userId?: string): Promise<RememberedPersonView & { messages: RemembranceMessageView[] }> {
    const person = await this.personOf(poiId, id);
    const messages = await this.messages.find({
      where: { person: { id } },
      relations: { author: true },
      order: { createdAt: 'DESC' },
      take: 500,
    });
    return {
      ...this.view(person, messages.length),
      messages: messages.map((m) => ({
        id: m.id,
        authorName: m.authorName ?? null,
        body: m.body,
        createdAt: m.createdAt,
        mine: !!userId && m.author?.id === userId,
      })),
    };
  }

  async create(poiId: string, dto: CreateRememberedPersonDto): Promise<RememberedPersonView> {
    const poi = await this.pois.findOne(poiId);
    const saved = await this.people.save(
      this.people.create({
        poi,
        name: dto.name.trim(),
        bornOn: dto.bornOn ?? null,
        diedOn: dto.diedOn,
        text: dto.text?.trim() || null,
        messagesOpen: dto.messagesOpen ?? true,
        anniversaryReminder: dto.anniversaryReminder ?? true,
      }),
    );
    return this.view(saved, 0);
  }

  async update(poiId: string, id: string, dto: UpdateRememberedPersonDto): Promise<RememberedPersonView> {
    const person = await this.personOf(poiId, id);
    if (dto.name !== undefined) person.name = dto.name.trim();
    if (dto.bornOn !== undefined) person.bornOn = dto.bornOn || null;
    if (dto.diedOn !== undefined) person.diedOn = dto.diedOn;
    if (dto.text !== undefined) person.text = dto.text?.trim() || null;
    if (dto.messagesOpen !== undefined) person.messagesOpen = dto.messagesOpen;
    if (dto.anniversaryReminder !== undefined) person.anniversaryReminder = dto.anniversaryReminder;
    const saved = await this.people.save(person);
    const counts = await this.countMessages([id]);
    return this.view(saved, counts.get(id) ?? 0);
  }

  async setPhoto(poiId: string, id: string, photoUrl: string | null): Promise<RememberedPersonView> {
    const person = await this.personOf(poiId, id);
    person.photoUrl = photoUrl;
    await this.people.save(person);
    const counts = await this.countMessages([id]);
    return this.view(person, counts.get(id) ?? 0);
  }

  async remove(poiId: string, id: string): Promise<void> {
    await this.people.remove(await this.personOf(poiId, id));
  }

  async addMessage(poiId: string, id: string, userId: string, body: string): Promise<RemembranceMessageView> {
    const person = await this.personOf(poiId, id);
    if (!person.messagesOpen) throw new ForbiddenException('messages_closed');
    const author = await this.users.findOne(userId);
    const saved = await this.messages.save(
      this.messages.create({ person, author: { id: author.id }, authorName: author.firstName ?? null, body: body.trim() }),
    );
    return { id: saved.id, authorName: saved.authorName ?? null, body: saved.body, createdAt: saved.createdAt, mine: true };
  }

  /** The author takes back their own words, or the team removes any (`asTeam`). */
  async removeMessage(poiId: string, messageId: string, userId: string | null, asTeam: boolean): Promise<void> {
    const message = await this.messages.findOne({
      where: { id: messageId, person: { poi: { id: poiId } } },
      relations: { author: true },
    });
    if (!message) throw new NotFoundException('Message not found');
    if (!asTeam && message.author?.id !== userId) throw new ForbiddenException();
    await this.messages.remove(message);
  }

  /**
   * Tells members of a community, once a year in the morning, that it is
   * the anniversary of someone it remembers. Runs every few minutes;
   * `now` is there for tests.
   */
  async sendAnniversaries(now = new Date()): Promise<number> {
    const clock = localTime(now, this.timeZone);
    if (clock.hour < REMIND_FROM_HOUR) return 0;
    const today = dayKey(clock);
    const [, month, day] = today.split('-');
    const candidates = await this.people
      .createQueryBuilder('person')
      .innerJoinAndSelect('person.poi', 'poi')
      .where('person.anniversary_reminder = true')
      .andWhere("to_char(person.died_on, 'MM') = :month", { month })
      .andWhere("(to_char(person.died_on, 'DD') = :day OR (to_char(person.died_on, 'MM-DD') = '02-29' AND :day = '28'))", { day })
      .andWhere('(person.reminded_on IS NULL OR person.reminded_on < :today)', { today })
      .getMany();
    const due = candidates.filter((p) => isAnniversary(p.diedOn, today));
    if (due.length === 0) return 0;

    const running = await this.modules.find({
      where: {
        poi: { id: In(due.map((p) => p.poi.id)) },
        moduleType: ModuleType.REMEMBRANCE,
        status: In([ModuleStatus.TRIAL, ModuleStatus.ACTIVE]),
      },
      relations: { poi: true },
    });
    const live = new Set(running.filter((m) => moduleFitsPlace(m.moduleType, m.poi.type)).map((m) => m.poi.id));
    let sent = 0;
    for (const person of due) {
      person.remindedOn = today;
      await this.people.save(person);
      if (!live.has(person.poi.id) || person.poi.closedAt || person.poi.suspendedAt) continue;
      const years = Number(today.slice(0, 4)) - Number(person.diedOn.slice(0, 4));
      const poi = person.poi;
      await this.notifications.notifyPoiMembers(poi.id, 'news', (reader) => ({
        title: poi.name,
        body: text(reader.language, years === 1 ? 'anniversaryOne' : 'anniversaryYears', {
          name: person.name,
          years: String(years),
        }),
        data: { screen: 'remembrance', id: person.id },
      }));
      sent++;
    }
    return sent;
  }

  private async personOf(poiId: string, id: string): Promise<RememberedPerson> {
    const person = await this.people.findOne({ where: { id, poi: { id: poiId } } });
    if (!person) throw new NotFoundException('Not found');
    return person;
  }

  private async countMessages(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.messages
      .createQueryBuilder('m')
      .select('m.person_id', 'id')
      .addSelect('COUNT(*)::int', 'count')
      .where('m.person_id IN (:...ids)', { ids })
      .groupBy('m.person_id')
      .getRawMany<{ id: string; count: number }>();
    return new Map(rows.map((r) => [r.id, Number(r.count)]));
  }

  private view(p: RememberedPerson, messageCount: number): RememberedPersonView {
    return {
      id: p.id,
      name: p.name,
      bornOn: p.bornOn ?? null,
      diedOn: p.diedOn,
      photoUrl: p.photoUrl ?? null,
      text: p.text ?? null,
      messagesOpen: p.messagesOpen,
      anniversaryReminder: p.anniversaryReminder,
      messageCount,
    };
  }

  private get timeZone(): string {
    const configured = this.config.get<string>('DEFAULT_TIME_ZONE');
    return isTimeZone(configured) ? configured : 'Europe/Madrid';
  }
}
