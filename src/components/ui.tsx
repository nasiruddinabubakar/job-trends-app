import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type TextProps, type ViewStyle } from 'react-native';

import { isDemoMode } from '@/lib/supabase';
import { radius, space, useColors } from '@/theme';

export function T({ tone = 'primary', size = 14, weight, style, ...props }: TextProps & {
  tone?: 'primary' | 'secondary' | 'muted' | 'accent' | 'up' | 'down';
  size?: number;
  weight?: '400' | '500' | '600' | '700';
}) {
  const c = useColors();
  const color = { primary: c.text, secondary: c.textSecondary, muted: c.muted, accent: c.accent, up: c.up, down: c.down }[tone];
  return <Text {...props} style={[{ color, fontSize: size, fontWeight: weight }, style]} />;
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const c = useColors();
  return (
    <View style={[{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: radius.lg, padding: space.lg }, style]}>
      {children}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: selected ? c.accent : c.border, backgroundColor: selected ? c.accent : c.surface, opacity: pressed ? 0.75 : 1 },
      ]}>
      <Text style={{ color: selected ? c.accentText : c.textSecondary, fontSize: 13, fontWeight: '500' }}>{label}</Text>
    </Pressable>
  );
}

/** A labelled, horizontally scrolling row of chips. */
export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

/** Single-select segmented control. */
export function Segmented<V extends string | number>({ options, value, onChange }: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  const c = useColors();
  return (
    <View style={[styles.segmented, { backgroundColor: c.surfaceAlt }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.segment, on && { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 }]}>
            <Text style={{ color: on ? c.text : c.textSecondary, fontSize: 13, fontWeight: on ? '600' : '500' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TechPill({ name }: { name: string }) {
  const c = useColors();
  return (
    <View style={[styles.pill, { backgroundColor: c.surfaceAlt }]}>
      <Text style={{ color: c.textSecondary, fontSize: 12 }}>{name}</Text>
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={c.accent} />
    </View>
  );
}

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
  return (
    <View style={styles.center}>
      <T weight="600">Couldn’t load data</T>
      <T tone="secondary" style={{ marginTop: space.xs, textAlign: 'center' }}>{message}</T>
      {onRetry && (
        <Pressable onPress={onRetry} style={{ marginTop: space.md }}>
          <T tone="accent" weight="600">Try again</T>
        </Pressable>
      )}
    </View>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={styles.center}>
      <T weight="600">{title}</T>
      {hint && <T tone="secondary" style={{ marginTop: space.xs, textAlign: 'center' }}>{hint}</T>}
    </View>
  );
}

export function DemoBanner() {
  const c = useColors();
  if (!isDemoMode) return null;
  return (
    <View style={[styles.banner, { backgroundColor: c.warningSoft }]}>
      <Text style={{ color: c.warning, fontSize: 12 }}>
        Demo mode: showing the 7 Dec 2026 seed pull. Add Supabase keys to .env to load live data.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1 },
  chipRow: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.xs },
  segmented: { flexDirection: 'row', borderRadius: radius.md, padding: 3, alignSelf: 'flex-start' },
  segment: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.sm, borderWidth: 1, borderColor: 'transparent' },
  pill: { paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, minHeight: 200 },
  banner: { paddingHorizontal: space.lg, paddingVertical: space.sm },
});
