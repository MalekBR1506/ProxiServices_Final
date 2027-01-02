import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  I18nManager,
  Pressable,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { currentLanguage, formatDate, formatNumber } from '@/lib/format';
import { minTouchTarget, useTheme } from '@/lib/theme';

import {
  barBoxes,
  barPath,
  columnAt,
  gridValues,
  labelledIndexes,
  niceMax,
  plotOffset,
  trend,
} from './bars';

export type WeekPoint = { weekStart: string; count: number };

const PLOT_HEIGHT = 140;
const AXIS_WIDTH = 32;

// Vertical bars, one per week, oldest on the left (skill proxiservice-charts): one series in the olive
// `primary` of the theme (the dark theme has its own), 3 light grid lines with the values on the side,
// a label under every other week and always under the last one. A tap on a column shows its value and
// its week; the other bars dim. For screen readers the chart is one image with a summary, and "Voir les
// chiffres" lists every week. The chart is drawn left to right in every language: time goes that way.
// The bars can be days or months too (the period overview): `label` gives the short text under a bar
// and `name` the longer one of the tooltip and of the list; without them, the bars are weeks.
export function WeeklyBars({
  title,
  weeks,
  label,
  name,
}: Readonly<{
  title: string;
  weeks: readonly WeekPoint[];
  label?: (start: string) => string;
  name?: (start: string) => string;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [showList, setShowList] = useState(false);
  const language = currentLanguage();

  const values = weeks.map((week) => week.count);
  const top = niceMax(Math.max(0, ...values));
  const plotWidth = Math.max(0, width - AXIS_WIDTH);
  const boxes = barBoxes(values, plotWidth, PLOT_HEIGHT, top);
  const column = weeks.length > 0 ? plotWidth / weeks.length : 0;
  const weekLabel = (index: number) =>
    label ? label(weeks[index].weekStart) : formatDate(weeks[index].weekStart, language);
  const pointName = (index: number) =>
    name
      ? name(weeks[index].weekStart)
      : t('admin.overview.chart.weekOf', { date: weekLabel(index) });
  const countText = (count: number) =>
    t('admin.overview.chart.bookings', { count, value: formatNumber(count, language) });

  const summary =
    weeks.length === 0
      ? title
      : t(`admin.overview.chart.summary.${trend(values)}`, {
          title,
          min: formatNumber(Math.min(...values), language),
          max: formatNumber(Math.max(...values), language),
        });

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const onPlotPress = (event: GestureResponderEvent) => {
    const x = plotOffset(event.nativeEvent.locationX, width, AXIS_WIDTH, I18nManager.isRTL);
    const index = columnAt(x, column, weeks.length);
    if (index !== null) setSelected(selected === index ? null : index);
  };
  const shown = labelledIndexes(weeks.length);

  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
        {title}
      </Text>

      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={summary}
        onLayout={onLayout}
        style={{ height: PLOT_HEIGHT + 24 }}
      >
        {width > 0 ? (
          <>
            {/* React Native swaps `left` and `right` in right to left, so the labels below move to the
                mirrored side; the drawing is mirrored too, so each label stays under its bar. */}
            <Svg
              width={width}
              height={PLOT_HEIGHT}
              style={{
                position: 'absolute',
                top: 0,
                transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined,
              }}
            >
              {gridValues(top).map((value) => {
                const y = PLOT_HEIGHT - (value / top) * PLOT_HEIGHT;
                const lineY = Math.min(Math.max(y, 0.5), PLOT_HEIGHT - 0.5);
                return (
                  <Line
                    key={value}
                    x1={AXIS_WIDTH}
                    x2={width}
                    y1={lineY}
                    y2={lineY}
                    stroke={colors.line}
                    strokeWidth={1}
                  />
                );
              })}
              {boxes.map((box, index) => (
                <Path
                  key={weeks[index].weekStart}
                  d={barPath({ ...box, x: box.x + AXIS_WIDTH })}
                  fill={colors.primary}
                  opacity={selected === null || selected === index ? 1 : 0.45}
                />
              ))}
            </Svg>

            {/* The values of the grid lines, on the side. */}
            {gridValues(top).map((value) => (
              <Text
                key={value}
                style={[
                  typography.small,
                  {
                    position: 'absolute',
                    left: 0,
                    width: AXIS_WIDTH - 4,
                    top: PLOT_HEIGHT - (value / top) * PLOT_HEIGHT - 8,
                    fontSize: typography.micro.fontSize,
                    color: colors.textMuted,
                  },
                ]}
              >
                {formatNumber(value, language)}
              </Text>
            ))}

            {/* One tap area over the whole plot, wider than 44 pt even with many weeks on a small phone
                (a column alone can be ~35 pt): the tap selects the column under the finger. */}
            <Pressable
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              onPress={onPlotPress}
              style={{ position: 'absolute', top: 0, left: 0, width, height: PLOT_HEIGHT }}
            />

            {/* The weeks under the bars. */}
            {shown.map((index) => (
              <Text
                key={weeks[index].weekStart}
                numberOfLines={1}
                style={[
                  typography.small,
                  {
                    position: 'absolute',
                    top: PLOT_HEIGHT + 4,
                    left: AXIS_WIDTH + index * column - column / 2,
                    width: column * 2,
                    textAlign: 'center',
                    fontSize: typography.micro.fontSize,
                    color: colors.textMuted,
                  },
                ]}
              >
                {weekLabel(index)}
              </Text>
            ))}
          </>
        ) : null}
      </View>

      {selected !== null && weeks[selected] ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.small, { color: colors.text, textAlign: 'center' }]}
        >
          <Text style={typography.bodyStrong}>{countText(weeks[selected].count)}</Text>
          {` · ${pointName(selected)}`}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showList }}
        onPress={() => setShowList(!showList)}
        style={{ minHeight: minTouchTarget, justifyContent: 'center' }}
      >
        <Text style={[typography.small, { color: colors.text, textDecorationLine: 'underline' }]}>
          {t(showList ? 'admin.overview.chart.hideFigures' : 'admin.overview.chart.showFigures')}
        </Text>
      </Pressable>
      {showList ? (
        <View style={{ gap: spacing.xs }}>
          {weeks.map((week, index) => (
            <View
              key={week.weekStart}
              accessible
              style={{ flexDirection: 'row', justifyContent: 'space-between' }}
            >
              <Text style={[typography.small, { color: colors.textMuted }]}>
                {pointName(index)}
              </Text>
              <Text style={[typography.small, { color: colors.text }]}>
                {countText(week.count)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
