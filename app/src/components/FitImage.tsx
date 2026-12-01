import { useEffect, useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';

// Until the picture's own size is known: the shape most photos have.
const DEFAULT_RATIO = 16 / 9;

/**
 * A picture shown whole, at the full width it is given and its own shape
 * (Seb, 1 Dec 2026): a poster, a flyer or a portrait is never cut to a
 * 16:9 band. Used for home page pictures, news and donation projects;
 * small thumbnails and logos still fill their square.
 */
export function FitImage({
  uri,
  style,
  accessibilityLabel,
}: {
  uri: string;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}) {
  const [ratio, setRatio] = useState(DEFAULT_RATIO);
  useEffect(() => {
    let live = true;
    Image.getSize(
      uri,
      (width, height) => {
        if (live && width > 0 && height > 0) setRatio(width / height);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [uri]);
  return (
    <Image
      source={{ uri }}
      style={[{ width: '100%' }, style, { aspectRatio: ratio }]}
      resizeMode="contain"
      accessibilityLabel={accessibilityLabel}
    />
  );
}
