import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatAge, formatPay, formatRating, formatSpend, label } from '@/lib/format';
import type { LatestJob } from '@/lib/types';
import { radius, space, useColors } from '@/theme';

import { T, TechPill } from './ui';

export function StatusBadge({ status }: { status: string }) {
  const c = useColors();
  if (status === 'new') return null;
  const strong = status === 'shortlisted' || status === 'applied' || status === 'interview' || status === 'won';
  return (
    <View style={[styles.badge, { backgroundColor: strong ? c.accentSoft : c.surfaceAlt }]}>
      <T size={11} weight="600" tone={strong ? 'primary' : 'secondary'}>{label(status)}</T>
    </View>
  );
}

export function JobCard({ job }: { job: LatestJob }) {
  const c = useColors();
  return (
    <Link href={{ pathname: '/job/[id]', params: { id: job.id } }} asChild>
      <Pressable
        style={StyleSheet.flatten([styles.card, { backgroundColor: c.surface, borderColor: c.border, opacity: job.ds_relevant ? 1 : 0.6 }])}>
        <View style={styles.headerRow}>
          <T tone="muted" size={12} style={{ flex: 1 }} numberOfLines={1}>
            {job.position} · {formatAge(job.posted_on)}
          </T>
          {job.top_rank != null && (
            <View style={[styles.badge, { backgroundColor: c.accent }]}>
              <T size={11} weight="700" style={{ color: c.accentText }}>Top {job.top_rank}</T>
            </View>
          )}
          <StatusBadge status={job.status} />
        </View>

        <T size={16} weight="600" numberOfLines={2} style={{ marginTop: 4 }}>{job.title}</T>

        <View style={styles.metaRow}>
          <T weight="600">{formatPay(job)}</T>
          <T tone="secondary" size={13}>{job.proposals_tier ? `${job.proposals_tier} proposals` : 'Proposals —'}</T>
        </View>
        <View style={styles.metaRow}>
          <T tone="secondary" size={13}>{formatSpend(job.client_spend)}</T>
          <T tone="secondary" size={13}>{formatRating(job.client_rating, job.client_reviews)}</T>
        </View>

        {job.tech.length > 0 && (
          <View style={styles.techRow}>
            {job.tech.slice(0, 3).map((t) => <TechPill key={t} name={t} />)}
            {job.tech.length > 3 && <T tone="muted" size={12}>+{job.tech.length - 3}</T>}
          </View>
        )}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: 2 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.sm, gap: space.md },
  techRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: space.md },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.sm },
});
