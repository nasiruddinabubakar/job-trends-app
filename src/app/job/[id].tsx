import { Stack } from 'expo-router/stack';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card, Chip, Empty, ErrorView, Loading, T, TechPill } from '@/components/ui';
import { formatDate, formatPay, formatRating, label } from '@/lib/format';
import { useJobDetail, useUpdateStatus } from '@/lib/queries';
import { STATUSES, type Snapshot } from '@/lib/types';
import { radius, space, useColors } from '@/theme';

export default function JobDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const { data, isLoading, error, refetch } = useJobDetail(id);
  const update = useUpdateStatus();

  if (isLoading) return <Loading />;
  if (error) return <ErrorView error={error} onRetry={refetch} />;
  if (!data) return <Empty title="Job not found" />;
  const { job, snapshots } = data;

  const openPost = () => {
    if (!job.url) return;
    if (Platform.OS === 'web') window.open(job.url, '_blank', 'noopener');
    else WebBrowser.openBrowserAsync(job.url);
  };

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: job.position }} />

      <View style={{ gap: space.xs }}>
        <T tone="muted" size={12}>
          {job.source.toUpperCase()} · posted {formatDate(job.posted_on, { day: 'numeric', month: 'short', year: 'numeric' })}
          {job.top_rank != null ? ` · Top ${job.top_rank}` : ''}
          {job.score != null ? ` · score ${job.score}` : ''}
        </T>
        <T size={20} weight="700">{job.title}</T>
        <T size={16} weight="600" style={{ marginTop: space.xs }}>{formatPay(job)}</T>
      </View>

      {job.url && (
        <Pressable onPress={openPost} style={({ pressed }) => [styles.primary, { backgroundColor: c.accent, opacity: pressed ? 0.8 : 1 }]}>
          <T weight="600" style={{ color: c.accentText }}>Open on {job.source === 'upwork' ? 'Upwork' : 'source'}</T>
        </Pressable>
      )}

      <Card>
        <SectionTitle>Status</SectionTitle>
        <View style={styles.wrap}>
          {STATUSES.map((s) => (
            <Chip key={s} label={label(s)} selected={job.status === s} onPress={() => update.mutate({ id: job.id, status: s })} />
          ))}
        </View>
        {update.isError && <T tone="down" size={12} style={{ marginTop: space.sm }}>Couldn’t save: {String((update.error as Error)?.message)}</T>}
      </Card>

      {(job.red_flags || job.proposal_angle || job.flags) && (
        <Card style={{ gap: space.md }}>
          {job.red_flags && <TextBlock title="Red flags" body={job.red_flags} tone="down" />}
          {job.proposal_angle && <TextBlock title="Proposal angle" body={job.proposal_angle} />}
          {job.flags && <TextBlock title="Data notes" body={job.flags} />}
        </Card>
      )}

      <Card>
        <SectionTitle>Technologies</SectionTitle>
        {job.tech.length ? (
          <View style={styles.wrap}>{job.tech.map((t) => <TechPill key={t} name={t} />)}</View>
        ) : (
          <T tone="muted">None recorded</T>
        )}
      </Card>

      <Card>
        <SectionTitle>Job</SectionTitle>
        <Field k="Position" v={job.position} />
        <Field k="Area" v={job.area} />
        <Field k="Type" v={label(job.job_type)} />
        <Field k="Budget as posted" v={job.budget_text} />
        <Field k="Experience" v={label(job.experience_level)} />
        <Field k="Duration" v={job.duration} />
        <Field k="Workload" v={job.workload} />
        <Field k="Contractor type" v={job.contractor_type} />
        <Field k="Min. job success" v={job.min_job_success != null ? `${job.min_job_success}%` : null} />
        <Field k="English" v={job.english_level} />
        <Field k="Preferred location" v={job.preferred_location} />
        <Field k="Full details read" v={job.is_enriched ? 'Yes' : 'No (search result only)'} />
      </Card>

      <Card>
        <SectionTitle>Client</SectionTitle>
        <Field k="Company" v={job.company} />
        <Field k="Location" v={job.client_location} />
        <Field k="Total spend" v={job.client_spend != null ? `$${Math.round(job.client_spend).toLocaleString()}` : null} />
        <Field k="Rating" v={job.client_rating != null ? formatRating(job.client_rating, job.client_reviews) : null} />
        <Field k="Jobs posted" v={job.client_jobs_posted} />
        <Field k="Hire rate" v={job.client_hire_rate != null ? `${job.client_hire_rate}%` : null} />
      </Card>

      <Card>
        <SectionTitle>Competition over time</SectionTitle>
        <SnapshotHistory snapshots={snapshots} />
      </Card>
    </ScrollView>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <T tone="muted" size={12} weight="600" style={{ marginBottom: space.sm }}>{String(children).toUpperCase()}</T>;
}

function TextBlock({ title, body, tone }: { title: string; body: string; tone?: 'down' }) {
  return (
    <View>
      <SectionTitle>{title}</SectionTitle>
      <T tone={tone ?? 'primary'} style={{ lineHeight: 20 }}>{body}</T>
    </View>
  );
}

function Field({ k, v }: { k: string; v: string | number | null | undefined }) {
  const c = useColors();
  if (v == null || v === '' || v === '—') return null;
  return (
    <View style={[styles.field, { borderColor: c.grid }]}>
      <T tone="secondary" size={13}>{k}</T>
      <T size={13} style={{ flexShrink: 1, textAlign: 'right' }}>{String(v)}</T>
    </View>
  );
}

function SnapshotHistory({ snapshots }: { snapshots: Snapshot[] }) {
  const c = useColors();
  if (!snapshots.length) return <T tone="muted">No snapshots yet.</T>;
  return (
    <View>
      <View style={[styles.snapRow, { borderColor: c.grid }]}>
        {['Checked', 'Proposals', 'Interviewing', 'Hired'].map((h) => (
          <T key={h} tone="muted" size={12} weight="600" style={styles.snapCell}>{h}</T>
        ))}
      </View>
      {[...snapshots].reverse().map((s) => (
        <View key={s.checked_at} style={[styles.snapRow, { borderColor: c.grid }]}>
          <T size={13} style={styles.snapCell}>{formatDate(s.checked_at)}</T>
          <T size={13} style={styles.snapCell}>{s.proposals_tier ?? '—'}</T>
          <T size={13} style={styles.snapCell}>{s.interviewing ?? '—'}</T>
          <T size={13} style={styles.snapCell}>{s.hired ?? '—'}</T>
        </View>
      ))}
      {snapshots.length === 1 && (
        <T tone="muted" size={12} style={{ marginTop: space.sm }}>One check so far. Daily pulls will fill in the history.</T>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.lg, gap: space.lg, maxWidth: 760, width: '100%', alignSelf: 'center', paddingBottom: space.xl * 2 },
  primary: { borderRadius: radius.md, paddingVertical: space.md, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  field: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  snapRow: { flexDirection: 'row', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  snapCell: { flex: 1 },
});
