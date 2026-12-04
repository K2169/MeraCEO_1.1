import { EXPERTISE_IDS, type ExpertiseId } from '@meraceo/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { EmptyState } from '@/components/empty-state';
import { FilterPills } from '@/components/filter-pills';
import { Icon } from '@/components/icon';
import { OptionChips } from '@/components/option-chips';
import { RecordSkeleton } from '@/components/record-skeleton';
import { RecoveryState } from '@/components/recovery-state';
import { SearchBar } from '@/components/search-bar';
import { TabScreen } from '@/components/tab-screen';
import { useDebounced } from '@/components/use-debounced';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { OwnerDiscoveryExplainerClip } from '@/features/dashboard/owner-explainer-clips';
import { activeFilterCount, FilterSheet, NO_FILTERS, type Filters } from '@/features/discovery/filter-sheet';
import { ExpertResultCard } from '@/features/needs/match-card';
import { BellButton } from '@/features/notifications/bell-button';
import { t } from '@/i18n';
import { api, classifyApiFailure, type ApiFailureKind, type Match, type Need } from '@/lib/api';

interface ExpertFilters {
  details: Filters;
  expertise: ExpertiseId | null;
  needId: string | null;
}

const DEFAULT_FILTERS: ExpertFilters = { details: NO_FILTERS, expertise: null, needId: null };

export default function OwnerDiscover() {
  const { colors, radius, space, type } = useTheme();
  const { token } = useSession();
  const router = useRouter();
  const { saved } = useLocalSearchParams<{ saved?: string }>();
  const onlySaved = saved === 'true';
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim());
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [draft, setDraft] = useState<ExpertFilters | null>(null);
  const [guide, setGuide] = useState(false);
  const [needs, setNeeds] = useState<Need[]>([]);
  const [needsFailure, setNeedsFailure] = useState<ApiFailureKind | null>(null);
  const [needsReload, setNeedsReload] = useState(0);
  const [results, setResults] = useState<Match[] | null>(null);
  const [feedFailure, setFeedFailure] = useState<ApiFailureKind | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedReload, setFeedReload] = useState(0);
  const currentSearch = useRef('');

  useFocusEffect(useCallback(() => {
    if (!token) return;
    let active = true;
    api.getNeeds(token).then(({ needs: allNeeds }) => {
      if (!active) return;
      const open = allNeeds.filter((need) => need.status === 'open');
      setNeeds(open);
      setFilters((current) => current.needId && !open.some((need) => need.id === current.needId)
        ? { ...current, needId: null } : current);
      setNeedsFailure(null);
    }).catch((error) => { if (active) setNeedsFailure(classifyApiFailure(error)); });
    return () => { active = false; };
  }, [token, needsReload]));

  useFocusEffect(useCallback(() => {
    if (!token) return;
    let active = true;
    const key = JSON.stringify([token, q, filters, onlySaved]);
    if (key !== currentSearch.current) {
      currentSearch.current = key;
      setResults(null);
      setFeedFailure(null);
    }
    setFeedLoading(true);
    api.searchProfessionals(token, { q, expertise: filters.expertise, needId: filters.needId, saved: onlySaved ? 'true' : null, ...filters.details })
      .then(({ professionals }) => {
        if (!active) return;
        setResults(professionals);
        setFeedFailure(null);
      })
      .catch((error) => { if (active) setFeedFailure(classifyApiFailure(error)); })
      .finally(() => { if (active) setFeedLoading(false); });
    return () => { active = false; };
  }, [token, q, filters, onlySaved, feedReload]));

  const filterCount = activeFilterCount(filters.details) + Number(Boolean(filters.expertise)) + Number(Boolean(filters.needId));
  const context = [needs.find((need) => need.id === filters.needId)?.title, filters.expertise && t(`expertise.${filters.expertise}`)].filter(Boolean).join(' · ');
  const savedEmpty = onlySaved && !filterCount && !q;

  function updateSaved(id: string, next: boolean) {
    setResults((current) => current?.flatMap((match) => {
      if (match.id !== id) return [match];
      return onlySaved && !next ? [] : [{ ...match, saved: next }];
    }) ?? null);
  }

  return (
    <TabScreen title={t('discover.title')} actions={
      <>
        <Pressable accessibilityRole="button" accessibilityLabel={t('discover.explainerTitle')} onPress={() => setGuide(true)}
          style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.72 : 1 })}>
          <Icon name="help-circle-outline" size={21} color={colors.primary} />
        </Pressable>
        <BellButton />
      </>
    }>
      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <SearchBar value={query} onChangeText={setQuery} hint={t('discover.searchHint')} />
          <Pressable accessibilityRole="button" accessibilityLabel={filterCount ? t('discover.activeFilters', { count: filterCount }) : t('filter.button')}
            onPress={() => setDraft(filters)}
            style={({ pressed }) => ({ minWidth: 48, minHeight: 48, borderRadius: radius.md, borderWidth: 1,
              borderColor: filterCount ? colors.primary : colors.border, backgroundColor: filterCount ? colors.blueSoft : colors.surface,
              flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md, gap: space.xs, opacity: pressed ? 0.75 : 1 })}>
            <Icon name="options-outline" size={20} color={colors.primary} />
            {filterCount > 0 ? <Text style={[type.footnote, { color: colors.primary }]}>{filterCount}</Text> : null}
          </Pressable>
        </View>
        <FilterPills pills={[{ value: 'all', label: t('inbox.all') }, { value: 'saved', label: t('discover.saved') }]}
          selected={onlySaved ? 'saved' : 'all'} onSelect={(value) => {
            if (value && (value === 'saved') !== onlySaved) router.setParams({ saved: value === 'saved' ? 'true' : 'false' });
          }} compact />
        {filterCount > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Text numberOfLines={2} style={[type.caption, { flex: 1, color: colors.muted }]}>{context || t('discover.activeFilters', { count: filterCount })}</Text>
            <Pressable accessibilityRole="button" onPress={() => setFilters(DEFAULT_FILTERS)}
              style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm, opacity: pressed ? 0.72 : 1 })}>
              <Text style={[type.caption, { color: colors.primary }]}>{t('filter.clear')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {results === null && !feedFailure ? <RecordSkeleton /> : null}
      {results && results.length > 0 ? (
        <View style={{ gap: space.md }}>
          <Text accessibilityRole="header" style={[type.caption, { color: colors.muted }]}>
            {results.length === 1 ? t('discover.countOne') : t('discover.count', { count: results.length })}
          </Text>
          {results.map((match) => (
            <ExpertResultCard key={match.id} match={match}
              needId={filters.needId ?? match.needId ?? needs[0]?.id} onSaved={(next) => updateSaved(match.id, next)} />
          ))}
        </View>
      ) : null}
      {results?.length === 0 && !feedFailure ? (
        <EmptyState icon={savedEmpty ? 'bookmark' : 'search-outline'} title={t(savedEmpty ? 'saved.emptyTitle' : 'discover.emptyTitle')}
          body={t(savedEmpty ? 'saved.emptyBody' : 'discover.emptyBody')} />
      ) : null}
      {feedFailure ? <RecoveryState kind={feedFailure} compact onRetry={() => setFeedReload((value) => value + 1)} retrying={feedLoading} /> : null}

      <FilterSheet visible={draft !== null} onClose={() => setDraft(null)} filters={draft?.details ?? filters.details}
        onChange={(details) => setDraft((current) => current && { ...current, details })}
        onClear={() => setDraft(DEFAULT_FILTERS)} onApply={() => {
          if (draft) setFilters(draft);
          setDraft(null);
        }} show={['industry', 'fee', 'format', 'availability']}>
        {draft ? (
          <>
            {needsFailure ? <RecoveryState kind={needsFailure} compact onRetry={() => setNeedsReload((value) => value + 1)} /> : null}
            {needs.length > 0 ? (
              <View style={{ gap: space.sm }}>
                <Text style={[type.caption, { color: colors.muted }]}>{t('filter.need')}</Text>
                <OptionChips options={needs.map((need) => ({ value: need.id, label: need.title }))} selected={draft.needId ? [draft.needId] : []}
                  onChange={([id]) => setDraft({ ...draft, needId: id === draft.needId ? null : id ?? null })} />
              </View>
            ) : null}
            <View style={{ gap: space.sm }}>
              <Text style={[type.caption, { color: colors.muted }]}>{t('filter.expertise')}</Text>
              <OptionChips options={EXPERTISE_IDS.map((id) => ({ value: id, label: t(`expertise.${id}`) }))} selected={draft.expertise ? [draft.expertise] : []}
                onChange={([id]) => setDraft({ ...draft, expertise: id === draft.expertise ? null : id ?? null })} />
            </View>
          </>
        ) : null}
      </FilterSheet>
      <BottomSheet visible={guide} onClose={() => setGuide(false)} title={t('discover.explainerTitle')}>
        {guide ? <OwnerDiscoveryExplainerClip showTitle={false} /> : null}
      </BottomSheet>
    </TabScreen>
  );
}
