import { EXPERTISE_IDS, type ExpertiseId } from '@meraceo/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SelectField } from '@/components/select-field';
import { OpportunityShortlistButton, useOpportunityShortlist } from '@/features/needs/opportunity-shortlist';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { EmptyState } from '@/components/empty-state';
import { FilterPills } from '@/components/filter-pills';
import { RecordSkeleton } from '@/components/record-skeleton';
import { RecoveryState } from '@/components/recovery-state';
import { TabScreen } from '@/components/tab-screen';
import { BellButton } from '@/features/notifications/bell-button';
import { SearchBar } from '@/components/search-bar';
import { useDebounced } from '@/components/use-debounced';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { activeFilterCount, FilterSheet, NO_FILTERS } from '@/features/discovery/filter-sheet';
import { OpportunityCard } from '@/features/needs/opportunity-card';
import { api, classifyApiFailure, type ApiFailureKind, type Opportunity } from '@/lib/api';
import { t } from '@/i18n';

// Professional opportunities (PRD P5): the feed of open needs that fit their expertise.
// It can be searched and filtered by expertise and industry.
export default function ProfessionalHome() {
  const { colors, radius, space, type } = useTheme();
  const { token } = useSession();
  const shortlist = useOpportunityShortlist();
  const [onlyShortlisted, setOnlyShortlisted] = useState(false);
  const [sort, setSort] = useState<'relevance' | 'title'>('relevance');
  const [timeline, setTimeline] = useState('all');
  const [query, setQuery] = useState('');
  const [expertise, setExpertise] = useState<ExpertiseId | null>(null);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sheet, setSheet] = useState(false);
  const [feedFailure, setFeedFailure] = useState<ApiFailureKind | null>(null);
  const [feedReload, setFeedReload] = useState(0);
  const [items, setItems] = useState<Opportunity[] | null>(null);
  const [total, setTotal] = useState(0);
  const [timelines, setTimelines] = useState<string[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reload, setReload] = useState(0);
  const q = useDebounced(query.trim());
  const currentSearch = useRef('');

  // Reload the feed each time this tab comes into view.
  useFocusEffect(useCallback(() => { setReload((n) => n + 1); shortlist.refresh(); }, [shortlist.refresh]));

  // Search again whenever the words or a filter changes.
  useEffect(() => {
    if (!token) return;
    let stale = false;
    const nextSearch = JSON.stringify([token, q, expertise, filters.industry, filters.fee, filters.format, timeline, onlyShortlisted, sort]);
    if (currentSearch.current !== nextSearch) {
      currentSearch.current = nextSearch;
      setItems(null);
    }
    setFeedFailure(null);
    setNextCursor(null);
    const params = { q, expertise, industry: filters.industry, fee: filters.fee, format: filters.format, timeline: timeline === 'all' ? null : timeline, shortlisted: onlyShortlisted ? 'true' as const : null, sort, cursor: 0, limit: 20 };
    api
      .getOpportunities(token, params)
      .then((r) => { if (!stale) { setItems(r.opportunities); setTotal(r.total ?? r.opportunities.length); setNextCursor(r.nextCursor ?? null); setTimelines(Array.isArray(r.timelines) ? r.timelines : []); } })
      .catch((error) => !stale && setFeedFailure(classifyApiFailure(error)));
    return () => {
      stale = true;
    };
  }, [token, q, expertise, filters.industry, filters.fee, filters.format, timeline, onlyShortlisted, sort, reload, feedReload, shortlist.ready]);

  async function loadMore() {
    if (!token || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const r = await api.getOpportunities(token, { q, expertise, industry: filters.industry, fee: filters.fee, format: filters.format, timeline: timeline === 'all' ? null : timeline, shortlisted: onlyShortlisted ? 'true' : null, sort, cursor: nextCursor, limit: 20 });
      setItems((current) => [...(current ?? []), ...r.opportunities]); setTotal(r.total); setNextCursor(r.nextCursor);
    } catch (error) { setFeedFailure(classifyApiFailure(error)); }
    finally { setLoadingMore(false); }
  }

  const filterCount = activeFilterCount(filters);
  const shown = items ?? [];


  return (
    <TabScreen title={t('opp.title')} actions={<BellButton />}>
      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <SearchBar value={query} onChangeText={setQuery} hint={t('opp.searchHint')} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('filter.button')}
            onPress={() => setSheet(true)}
            style={{ width: 48, height: 48, borderRadius: radius.md, borderWidth: 1.5, borderColor: filterCount ? colors.primary : colors.border, backgroundColor: filterCount ? colors.blueSoft : colors.surface, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="options-outline" size={22} color={colors.primary} />
          </Pressable>
        </View>
        <FilterPills
          pills={[{ value: null, label: t('filter.allExpertise') }, ...EXPERTISE_IDS.map((id) => ({ value: id, label: t(`expertise.${id}`) }))]}
          selected={expertise}
          onSelect={setExpertise}
          compact
        />
      </View>

      <View style={{ gap: space.md }}>
        <FilterPills compact pills={[{ value: 'all', label: t('opp.all') }, { value: 'shortlisted', label: t('opp.shortlisted') }]} selected={onlyShortlisted ? 'shortlisted' : 'all'} onSelect={(value) => setOnlyShortlisted(value === 'shortlisted')} />
        <Text style={[type.caption, { color: colors.muted }]}>{t('opp.shortlistAccount')}</Text>
        {shortlist.failed ? <Button label={t('common.retry')} onPress={shortlist.retry} /> : null}
        <SelectField label={t('opp.sort')} placeholder={t('common.select')} value={sort} options={[{ value: 'relevance', label: t('opp.sortRelevance') }, { value: 'title', label: t('opp.sortTitle') }]} onChange={setSort} />
        <SelectField label={t('opp.timeline')} placeholder={t('common.select')} value={timeline} options={[{ value: 'all', label: t('opp.allTimelines') }, ...timelines.map((value) => ({ value, label: value }))]} onChange={setTimeline} />
      </View>
      {feedFailure ? <RecoveryState kind={feedFailure} compact onRetry={() => setFeedReload((value) => value + 1)} retrying={items === null && feedReload > 0} /> : items === null ? <RecordSkeleton /> : null}

      {onlyShortlisted && !shortlist.ready ? items === null ? null : <RecordSkeleton count={1} /> : items && shown.length > 0 ? (
        <View style={{ gap: space.md }}>
          <Text style={[type.caption, { color: colors.muted }]}>{t('opp.count', { count: total })}</Text>
          {shown.map((item) => (
            <View key={item.id} style={{ gap: space.sm }}><OpportunityCard item={item} /><OpportunityShortlistButton id={item.id} /></View>
          ))}
          {nextCursor ? <Button label={loadingMore ? t('common.loading') : t('opp.loadMore')} disabled={loadingMore} onPress={loadMore} /> : null}
        </View>
      ) : items ? (
        <EmptyState icon="search-outline" title={t('opp.emptyTitle')} body={t('opp.emptyBody')} />
      ) : null}

      <FilterSheet visible={sheet} onClose={() => setSheet(false)} filters={filters} onChange={setFilters} show={['industry', 'fee', 'format']} />
    </TabScreen>
  );
}
