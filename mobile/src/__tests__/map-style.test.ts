import { getMapStyle } from '@/lib/map-style';
import { darkColors, lightColors } from '@/lib/theme';

describe('map style', () => {
  it('uses the default map in light mode', () => {
    expect(getMapStyle(false, lightColors)).toEqual([]);
  });

  it('builds the dark map from the dark theme colours only', () => {
    const style = getMapStyle(true, darkColors);
    expect(style.length).toBeGreaterThan(0);

    const colours = style.flatMap((rule) =>
      rule.stylers.flatMap((styler) => ('color' in styler ? [styler.color] : [])),
    );
    const allowed = new Set<string>(Object.values(darkColors).filter((v) => typeof v === 'string'));
    expect(colours.length).toBeGreaterThan(0);
    for (const colour of colours) expect(allowed.has(colour)).toBe(true);
  });

  it('paints the land with the surface colour', () => {
    const land = getMapStyle(true, darkColors).find((rule) => rule.elementType === 'geometry');
    expect(land?.stylers[0]).toEqual({ color: darkColors.surface });
  });
});
