import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import TabRow from './shell/TabRow.jsx';
import ScopeBar, { scopeChips } from './shell/ScopeBar.jsx';
import { multiLabel } from './shell/ChipMenu.jsx';
import { useScope } from './shell/useScope.js';
import { useScopedMatches } from './shell/useScopedMatches.js';
import { SCOPE_KEYS, ALL_MARKER, describeScope, valueCounts } from './shell/scopeModel.js';
import { ROW_DIMS, ROW_KEYS, MIN_KEY, MIN_STEPS, parseRowFilters, cutAggregated, rowOptions, describeRowFilters, readMinMatches, atLeastMatches } from './shell/rowFilters.js';
import { tierMatchCount } from './utils/performanceTier.js';
import { CHAR_FILTER_KEYS, characterChips, readCharFilters } from './pages/characters/characterFilters.js';
import { useQueryUpdate, prettySearch } from './shell/useQueryUpdate.js';
import { useCameFrom } from './shell/useCameFrom.js';
import TeamLogo from './components/TeamLogo.jsx';
import CharactersPage from './pages/CharactersPage.jsx';
import HomePage from './pages/HomePage.jsx';
import MetaPage from './pages/MetaPage.jsx';
import TeamsPage from './pages/TeamsPage.jsx';
import TeamPage from './pages/TeamPage.jsx';
import MatchesPage from './pages/MatchesPage.jsx';
import MatchPage from './pages/MatchPage.jsx';
import { matchRows, matchName, readMatchesView } from './pages/matches/matchRows.js';
import { performanceRows, openParams, readPerfFilters } from './pages/matches/performanceRows.js';
import { performanceChips } from './pages/matches/performanceChips.jsx';
import { buildMatchSlugIndex, matchUrlKey, resolveMatchParam, matchSlug } from './utils/matchSlug.js';
import { readMatch, battleDataOf } from './utils/matchRecord.js';
import { isElite } from './utils/elite.js';
import { lineupIndex } from './utils/transformation.js';
import { teamRows, readVs } from './pages/teams/teamRows.js';
import { teamByTag, teamBySlug } from './utils/teams.js';
import { leagueBuilds, readMetaTab, readBuildFilters, DEFAULT_FLOOR } from './pages/meta/buildRows.js';
import { buildChips } from './pages/meta/buildChips.jsx';
import { aiChips } from './pages/meta/aiChips.jsx';
import { readAiFilters } from './pages/meta/aiRows.js';
import { capsuleChips } from './pages/meta/capsuleChips.jsx';
import { readCapsuleFilters } from './pages/meta/capsuleRows.js';
import { prepareCharacterAveragesData, prepareMatchDetailsData } from './utils/workbookColumns.js';
import { workbookSheets } from './utils/workbookSheets.js';
import { exportToExcel } from './utils/excelExport.js';
import { loadCapsuleData } from './utils/capsuleDataProcessor.js';
import { parseCharacterCSV } from './utils/statCalculations.js';
import { getAggregatedCharacterData } from './utils/aggregation/characterAggregation.js';
import { getTeamAggregatedData } from './utils/aggregation/teamAggregation.js';
import { getPositionBasedData } from './utils/aggregation/positionAggregation.js';
import { filterAggregatedData } from './utils/aggregation/filterAggregated.js';
import { TIERS } from './utils/tierScale.js';
import { NavBar } from '@szl/ui';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import CharacterPage from './pages/CharacterPage.jsx';
import { ROUTES, pathForView, viewForPath, isSandboxPath } from './routes.js';
import {
  buildCharacterSlugIndex,
  resolveCharacterParam,
  characterUrlKey,
  slugifyCharacterName,
} from './utils/characterSlug.js';
import { Shield } from 'lucide-react';
import SandboxPanel from './pages/sandbox/SandboxPanel.jsx';
// Reference data CSVs (raw imports) - now using shared referencedata folder
import charactersCSV from '../../../referencedata/characters.csv?raw';

// The page filters' URL params, which Clear all removes with the site-wide ones.
// Whether a match has an Elite (utils/elite.js), from the Match page's own
// reading, so a fusion's split counts. Cached per loaded file: the Matches
// list asks only while its Elite filter is set.
const eliteCache = new WeakMap();
function hasElite(content, lookups) {
  if (!content || typeof content !== 'object') return false;
  if (eliteCache.has(content)) return eliteCache.get(content);
  const m = readMatch(content, lookups);
  const yes = !!m && m.sides.some(s => s.characters.some(c => isElite(c.stats.damageDone)));
  eliteCache.set(content, yes);
  return yes;
}

const PAGE_FILTER_KEYS = ['char', 'cap', 'type', 'ctype', 'cost', 'uses', ...CHAR_FILTER_KEYS];
import capsulesCSV from '../../../referencedata/capsules.csv?raw';
import mapsCSV from '../../../referencedata/maps.csv?raw';
// Utility to extract tags from a match file object (returns null if not present)
function extractTagsFromMatchFile(content) {
  if (!content || typeof content !== 'object') return null;
  // Accept either a top-level 'tags' object or legacy fields
  if (content.tags && typeof content.tags === 'object') {
    return content.tags;
  }
  // Optionally, fallback: try to infer from legacy fields (future-proofing)
  return null;
}

export default function App() {
  const [selectedFilePath, setSelectedFilePath] = useState(null);
  const [fileContent, setFileContent] = useState(null);
  // viewType lives in the URL, not in state.
  //
  // Keeping the setter's name and signature means the ~10 existing
  // setViewType() call sites and the view dropdowns keep working
  // untouched - they now navigate instead of setting state, and the view
  // becomes linkable, refreshable and shareable for free.
  const location = useLocation();
  const navigate = useNavigate();
  const { charParam: leagueCharParam, teamParam, matchParam: leagueMatchParam, '*': sandboxRest } = useParams();
  const [searchParams] = useSearchParams();
  const viewType = viewForPath(location.pathname);
  // The data source comes from the URL too: the Sandbox (/sandbox/...) runs the
  // same views over uploaded files, everywhere else is the league's corpus.
  // `mode` keeps its old name and values so the views' existing checks work.
  const sandbox = isSandboxPath(location.pathname);
  const mode = sandbox ? 'manual' : 'reference';
  // A character's page: /characters/<slug>, or /sandbox/characters/<slug> over
  // the uploads (read from the Sandbox's splat).
  const charParam = sandbox
    ? (/^characters\/[^/]+$/.test(sandboxRest || '') ? decodeURIComponent(sandboxRest.slice('characters/'.length)) : null)
    : leagueCharParam;
  // Where a character's page lives: the league's, or the Sandbox's.
  const charPath = useCallback(key => (sandbox ? ROUTES.sandbox : '') + ROUTES.character(key), [sandbox]);
  // The query string without the detail pages' own params: the Character page's
  // `build`, `for`, `form` and `pos`, the Team page's `vs`, and a page's open
  // `tab`. They belong to one character's or team's page: they must not ride
  // along to the leaderboard, another view or another character. The data-scope
  // params do. (`pos` is also the Characters table's own chip, so it is only
  // dropped from a character's page.)
  const scopeSearch = useMemo(() => {
    const params = new URLSearchParams(location.search);
    params.delete('tab');
    params.delete('build');
    params.delete('form');
    return prettySearch(params);
  }, [location.search, location.pathname]);
  // Only the scope params: what the section tabs and character links carry, so
  // a page's own params (view, sort, pos) stay on that page.
  const scopeOnlySearch = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const kept = new URLSearchParams();
    for (const k of [...SCOPE_KEYS, ...ROW_KEYS, ALL_MARKER]) if (params.has(k)) kept.set(k, params.get(k));
    return prettySearch(kept);
  }, [location.search]);
  const setViewType = useCallback(
    // In the Sandbox only the filters ride along (its uploads have no scope).
    (next) => navigate(pathForView(next, { sandbox }) + (sandbox ? scopeOnlySearch : scopeSearch)),
    [navigate, scopeSearch, scopeOnlySearch, sandbox]
  );

  // ---- data scope and loading ----------------------------------------------
  // The scope bar's tag filter (in the URL) decides which matches load; the
  // file tree no longer does. See shell/useScope.js and shell/useScopedMatches.js.
  const scopeState = useScope(!sandbox);
  const { matches: scopedMatches, loading: scopedLoading } = useScopedMatches(scopeState.paths, !sandbox);
  const dataLoading = !sandbox && (!scopeState.ready || scopedMatches === null || scopedLoading);
  const [manualFiles, setManualFiles] = useState([]);
  const [expandedPositions, setExpandedPositions] = useState({}); // Expanded state for position accordions in matchups
  const [selectedBuildIndex, setSelectedBuildIndex] = useState({}); // Track selected build index per character
  const [selectedBuildSort, setSelectedBuildSort] = useState({}); // Track sort column+dir per character build table
  const [activeBuildFilters, setActiveBuildFilters] = useState({}); // Track active build filter per character
  const [positionMatchTypeFilters, setPositionMatchTypeFilters] = useState(['2v2', '3v3', '4v4', '5v5']); // Match type filters for position analysis

  // The league views read `fileContent` (an array of {name, content, tags}) and
  // `selectedFilePath`, as they did when the file tree filled them; the scope
  // now does. An opened match (/matches/<slug>) lives in openedMatch instead,
  // so opening one never replaces the scope's data.
  useEffect(() => {
    if (sandbox) return;
    setFileContent(scopedMatches);
    setSelectedFilePath(scopeState.paths);
  }, [sandbox, scopedMatches, scopeState.paths]);

  // Moving into the Sandbox swaps the data source for the uploads, which its
  // views read from manualFiles.
  const wasSandbox = useRef(sandbox);
  useEffect(() => {
    if (wasSandbox.current === sandbox) return;
    wasSandbox.current = sandbox;
    if (sandbox) {
      setFileContent(null);
      setSelectedFilePath(null);
    }
  }, [sandbox]);
  
  // Search and filter state for Aggregated Character Performance
  const [selectedCharacters, setSelectedCharacters] = useState([]);
  // Score window and tier selection. These replaced the five performance-level
  // chips - see filterAggregated.js for why those were unsound. They are
  // independent and combine with AND: tiers are the quick read, the window is
  // the precise one. scoreRange null means no window; selectedTiers holds every
  // tier by default, which the filter treats as no tier filter.
  const [scoreRange, setScoreRange] = useState(null);
  const [selectedTiers, setSelectedTiers] = useState(() => [...TIERS]);
  const [minMatches, setMinMatches] = useState(1);
  const [maxMatches, setMaxMatches] = useState(999);
  const [sortBy, setSortBy] = useState('combatScore');
  const [sortDirection, setSortDirection] = useState('desc');
  const [selectedTeams, setSelectedTeams] = useState([]);
  const [selectedAIStrategies, setSelectedAIStrategies] = useState([]);
  const [selectedMaps, setSelectedMaps] = useState([]);

  // Reset selected build tabs to "First" whenever any filter changes so stale indices don't produce blank cards
  useEffect(() => {
    setSelectedBuildIndex({});
    setSelectedBuildSort({});
    setActiveBuildFilters({});
  }, [selectedTeams, selectedAIStrategies, selectedMaps, selectedCharacters, scoreRange, selectedTiers, minMatches, maxMatches, sortBy, sortDirection]);

  const charMap = useMemo(() => parseCharacterCSV(charactersCSV), []);

  // Bidirectional id <-> slug lookup, for the /characters/:charParam deep link.
  const charSlugIndex = useMemo(() => buildCharacterSlugIndex(charactersCSV), []);

  // Character name -> the key its page URL uses (a name slug, or the raw id for
  // a character not yet in characters.csv). The leaderboard links each row to
  // its character page with this.
  const charUrlKeyByName = useMemo(() => {
    const byName = new Map();
    for (const [id, name] of charSlugIndex.idToName) {
      if (!byName.has(name)) byName.set(name, characterUrlKey(id, charSlugIndex));
    }
    return byName;
  }, [charSlugIndex]);

  // CANONICALISE a character deep link: a raw id is accepted forever (old links,
  // and characters that appear in match data before characters.csv gains a row),
  // but if that character has a slug the URL is rewritten to it, so the legible
  // form is what lands in the address bar and in whatever someone copies out of
  // it. replace: true because the id URL should not become a back-button stop.
  //
  // Note what this deliberately does NOT do: narrow selectedCharacters. The route
  // renders a real page now, so the leaderboard filter is left untouched - the
  // rank on the page means "among the characters in this data scope", which a
  // one-character filter would flatten to #1 of 1, and Back should return the
  // visitor to the view they actually had.
  useEffect(() => {
    if (!charParam) return;
    const id = resolveCharacterParam(charParam, charSlugIndex);
    if (!id) return; // unknown character - the page renders a not-found notice
    const canonical = characterUrlKey(id, charSlugIndex);
    if (canonical && canonical !== charParam) {
      navigate(charPath(canonical) + location.search, { replace: true });
    }
  }, [charParam, charSlugIndex, navigate, location.search, charPath]);
  const capsuleInfo = useMemo(() => loadCapsuleData(capsulesCSV), []);
  const capsuleMap = capsuleInfo.capsuleMap;
  
  // Parse maps.csv to create map ID to name lookup
  const mapsMap = useMemo(() => {
    const map = {};
    const lines = mapsCSV.trim().split('\n');
    
    for (let i = 1; i < lines.length; i++) { // Skip header
      const line = lines[i].trim();
      if (!line) continue;
      
      const [mapName, mapId] = line.split(',').map(s => s.trim());
      if (mapId && mapName) {
        map[mapId] = mapName;
      }
    }
    
    return map;
  }, []);
  
  // Convert AI strategies array to map for efficient lookup by ID
  const aiStrategies = useMemo(() => {
    const map = {};
    if (capsuleInfo.aiStrategies && Array.isArray(capsuleInfo.aiStrategies)) {
      capsuleInfo.aiStrategies.forEach(strategy => {
        if (strategy.id) {
          map[strategy.id] = strategy;
        }
      });
    }
    return map;
  }, [capsuleInfo.aiStrategies]);


  // Aggregated data for reference mode (single file only)
  // The Matches page's Performances table is one row per character per match.
  const performancesView = viewType === 'matches' && readMatchesView(searchParams) === 'performances';
  const rawAggregated = useMemo(() => {
    if (mode === 'reference' && (viewType === 'aggregated' || viewType === 'home' || viewType === 'meta' || (viewType === 'teams' && teamParam) || performancesView) && fileContent) {
      // If fileContent is an array, use as is; if single file, wrap in array
      const filesArr = Array.isArray(fileContent)
        ? fileContent
        : fileContent.error ? [] : [{ name: selectedFilePath ? selectedFilePath.join(' / ') : 'Selected File', content: fileContent }];
      return getAggregatedCharacterData(filesArr, charMap, capsuleMap, aiStrategies, mapsMap);
    } else if (mode === 'manual' && (viewType === 'aggregated' || viewType === 'meta' || performancesView) && manualFiles.length > 0) {
      return getAggregatedCharacterData(manualFiles, charMap, capsuleMap, aiStrategies, mapsMap);
    }
    return [];
  }, [mode, viewType, teamParam, performancesView, charMap, capsuleMap, aiStrategies, manualFiles, fileContent, selectedFilePath]);

  // ---- the performance filters (shell/rowFilters.js) --------------------------
  // Played for, Opponent, Position, Result, AI strategy, Build type, Map,
  // Transformed and Elite keep or drop single performances, so every figure
  // built from the character rows follows them. Pages that apply one
  // themselves skip it here: the Character page its Played for and Position
  // cuts (its lists keep every option), Meta's AI strategies its AI filter
  // (a strategy is compared with the same characters on the others), the Team
  // pages all of them (their figures come from whole matches).
  const rowKey = ROW_KEYS.map(k => searchParams.get(k) || '').join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rowFilters = useMemo(() => parseRowFilters(searchParams), [rowKey]);
  const metaTabNow = viewType === 'meta' ? readMetaTab(searchParams) : null;
  const matchFloor = readMinMatches(searchParams);
  const rowSkip = useMemo(() => (charParam ? ['for', 'pos', MIN_KEY]
    : viewType === 'teams' ? ROW_KEYS
      // Meta counts the Matches played floor on its own rows' uses (AI
      // strategies, Capsules) or has its own Uses chip (Builds).
      : metaTabNow === 'ai' ? ['ai', MIN_KEY] : metaTabNow ? [MIN_KEY] : []), [charParam, viewType, metaTabNow]);
  const cutRows = useMemo(
    () => cutAggregated(rawAggregated, rowFilters, { skip: rowSkip, charMap, mapsMap }),
    [rawAggregated, rowFilters, rowSkip, charMap, mapsMap]);
  // Then Matches played, the floor on characters (not on the Character page, whose one character it would hide).
  const aggregatedData = useMemo(
    () => (rowSkip.includes(MIN_KEY) ? cutRows : atLeastMatches(cutRows, matchFloor)),
    [cutRows, rowSkip, matchFloor]);
  // Played for and Opponent on the pages that list whole matches or teams:
  // the matches with one of those teams in them (both, when both are set).
  const forTags = useMemo(() => (rowFilters.for || []).map(v => teamBySlug(v, [])?.tag).filter(Boolean), [rowFilters]);
  const vsTags = useMemo(() => (rowFilters.vs || []).map(v => teamBySlug(v, [])?.tag).filter(Boolean), [rowFilters]);
  const inTeams = useCallback(f => {
    if (!forTags.length && !vsTags.length) return true;
    const t = (f.tags && f.tags.team) || (scopeState.tagsIndex && scopeState.tagsIndex[f.name] && scopeState.tagsIndex[f.name].team) || [];
    const ts = Array.isArray(t) ? t : [t];
    return (!forTags.length || ts.some(x => forTags.includes(x))) && (!vsTags.length || ts.some(x => vsTags.includes(x)));
  }, [forTags, vsTags, scopeState.tagsIndex]);

  // Position-based data for advanced analysis (single file only)
  const positionData = useMemo(() => {
    if (mode === 'reference' && (viewType === 'aggregated' || viewType === 'meta') && fileContent) {
      const filesArr = Array.isArray(fileContent)
        ? fileContent
        : fileContent.error ? [] : [{ name: selectedFilePath ? selectedFilePath.join(' / ') : 'Selected File', content: fileContent }];
      return getPositionBasedData(filesArr, charMap, capsuleMap, positionMatchTypeFilters);
    } else if (mode === 'manual' && (viewType === 'aggregated' || viewType === 'meta') && manualFiles.length > 0) {
      return getPositionBasedData(manualFiles, charMap, capsuleMap, positionMatchTypeFilters);
    }
    return {};
  }, [mode, viewType, charMap, capsuleMap, manualFiles, fileContent, selectedFilePath, positionMatchTypeFilters]);

  // Team aggregated data for team rankings
  const teamAggregatedData = useMemo(() => {
    if (mode === 'reference' && (viewType === 'aggregated' || viewType === 'meta' || viewType === 'teams') && fileContent) {
      const filesArr = Array.isArray(fileContent)
        ? fileContent
        : fileContent.error ? [] : [{ name: selectedFilePath ? selectedFilePath.join(' / ') : 'Selected File', content: fileContent }];
      return getTeamAggregatedData(viewType === 'teams' && !teamParam ? filesArr.filter(inTeams) : filesArr, charMap, capsuleMap, aiStrategies);
    } else if (mode === 'manual' && (viewType === 'aggregated' || viewType === 'meta' || viewType === 'teams') && manualFiles.length > 0) {
      return getTeamAggregatedData(manualFiles, charMap, capsuleMap, aiStrategies);
    }
    return [];
  }, [mode, viewType, teamParam, inTeams, charMap, capsuleMap, aiStrategies, manualFiles, fileContent, selectedFilePath]);

  // Filtered and sorted aggregated data based on search and filters.
  // The implementation lives in utils/aggregation/filterAggregated.js (extracted
  // in Phase 3); this memo only feeds component state into it. charMap is in the
  // dep array now for honesty - it is memoised with [] so it never actually changes.
  const filteredAggregatedData = useMemo(
    () => filterAggregatedData(aggregatedData, {
      selectedCharacters,
      selectedTeams,
      selectedAIStrategies,
      selectedMaps,
      minScore: scoreRange ? scoreRange[0] : 0,
      maxScore: scoreRange ? scoreRange[1] : null,
      tiers: selectedTiers.length === TIERS.length ? null : selectedTiers,
      minMatches,
      maxMatches,
      sortBy,
      sortDirection,
      activeBuildFilters,
      charMap,
    }),
    [aggregatedData, selectedCharacters, scoreRange, selectedTiers, minMatches, maxMatches,
     sortBy, sortDirection, selectedTeams, selectedAIStrategies, selectedMaps,
     activeBuildFilters, charMap]
  );

  // The population a character's performance level and stat bars are measured
  // against. Deliberately NOT filteredAggregatedData: measuring against the
  // post-filter list made the levels self-referential - deselecting "Excellent"
  // re-ranked whoever was left, so a character could turn green without their
  // score changing at all.
  //
  // The rule: filters that change WHICH MATCHES COUNT (team / AI strategy / map,
  // and the build filters) define the field, because they genuinely change each
  // character's stats. Filters that only change WHAT YOU ARE LOOKING AT
  // (performance level, character selection, the match-count window) must not.
  // Passing all five levels disables the level filter - see filterAggregated.js.
  //
  // Phase 3 replaces this with absolute tier cutoffs, at which point no reference
  // population is needed at all.
  // The Character page's "Played for" (`for=<team slug>`): only the matches the
  // character played for that team. A Team page's roster links set it, so the
  // page opens on the numbers the roster row showed.
  const forTeam = useMemo(
    () => (charParam ? teamBySlug(searchParams.get('for'), []) : null),
    [charParam, searchParams]
  );
  const performanceReference = useMemo(
    () => filterAggregatedData(aggregatedData, {
      selectedTeams: forTeam ? [forTeam.tag] : selectedTeams,
      selectedAIStrategies,
      selectedMaps,
      activeBuildFilters,
      charMap,
    }),
    [aggregatedData, forTeam, selectedTeams, selectedAIStrategies, selectedMaps, activeBuildFilters, charMap]
  );

  // ---- /characters/<name-slug> ---------------------------------------------
  //
  // Ranked against performanceReference, not filteredAggregatedData. That memo
  // above explains why at length; the short version is that it applies the
  // filters which change WHICH MATCHES COUNT and ignores the ones that only
  // change what you are looking at. So '#12 of 107' means the same thing however
  // the visitor has sorted or narrowed the table, and it is already sorted by
  // score descending, which is what a rank should mean here.
  const deepLinkedCharacter = useMemo(() => {
    if (!charParam) return null;
    const id = resolveCharacterParam(charParam, charSlugIndex);
    // A character can reach match data before characters.csv gains a row, in
    // which case there is no name to join on - fall back to the raw URL segment.
    const wanted = (id && charSlugIndex.idToName.get(id)) || charParam;

    // Three ways to have no character, and they must not be confused.
    //
    // "Nothing aggregated yet" is NOT a loading signal - a filter combination
    // that matches no files (S1 + Season is empty today: every S1 file is tagged
    // Test) leaves this empty forever, and treating that as loading spins a
    // spinner that never resolves. Ask the actual loading signals instead: the
    // scope is not final yet, or its matches are still arriving.
    //
    // An empty scope is a dead end, not a missing character - say which,
    // because "no data for Toppo" sends someone looking for the wrong problem.
    if (!sandbox && scopeState.ready && scopeState.paths && scopeState.paths.length === 0) {
      return { label: wanted, character: null, reason: 'empty-scope' };
    }
    if (dataLoading) {
      return { label: wanted, character: null, reason: 'loading' };
    }

    const i = performanceReference.findIndex(c => c.name === wanted);
    if (i === -1) return { label: wanted, character: null, reason: 'not-found' };
    return {
      label: wanted,
      id,
      character: performanceReference[i],
      rank: i + 1,
      totalInScope: performanceReference.length,
      // Played for one team: the same character over every team, so its Usage
      // tab can still list them all and switch between them.
      teamsRow: forTeam ? aggregatedData.find(c => c.name === wanted) || null : null,
    };
  }, [charParam, charSlugIndex, performanceReference, scopeState.ready, scopeState.paths, dataLoading, forTeam, aggregatedData, sandbox]);

  // What the numbers on that page actually cover. Built from the scope in the
  // query string, so the page's own description of its scope and the link
  // someone pasted cannot disagree - they are the same source.

  // ---- what the shell and the list pages need --------------------------------
  // Character name -> the id its portrait is filed under.
  const charIdByName = useMemo(() => {
    const byName = new Map();
    for (const [id, name] of charSlugIndex.idToName) if (!byName.has(name)) byName.set(name, id);
    return byName;
  }, [charSlugIndex]);
  const charIdFor = useCallback(name => charIdByName.get(name) || null, [charIdByName]);
  // A character's page, carrying the scope so its numbers match the list's.
  // In the Sandbox it is the Sandbox's page over the uploads (2026-09-30).
  const characterLinkFor = useCallback(
    name => charPath(charUrlKeyByName.get(name) || name) + scopeOnlySearch,
    [charUrlKeyByName, scopeOnlySearch, sandbox, charPath]
  );

  // ---- /teams and /teams/<slug> ---------------------------------------------
  // Whole-team rows for the Teams table and the Team page's ranks. A team's link
  // carries only the scope, like a character's; none in the Sandbox.
  const allTeamRows = useMemo(() => teamRows(teamAggregatedData), [teamAggregatedData]);
  // The Teams table: Played for keeps those teams, Opponent drops the teams
  // picked (every other team's figures are then its matches against them).
  const listTeamRows = useMemo(() => allTeamRows.filter(r => (!forTags.length || forTags.includes(r.tag)) && !vsTags.includes(r.tag)),
    [allTeamRows, forTags, vsTags]);
  const teamLinkFor = useCallback(
    tag => (sandbox || !tag ? null : ROUTES.team(teamByTag(tag).slug) + scopeOnlySearch),
    [scopeOnlySearch, sandbox]
  );
  // The same three ways to have no team as a character page has: still loading,
  // an empty scope, or a name that played no matches in scope.
  const deepLinkedTeam = useMemo(() => {
    if (!teamParam) return {};
    const team = teamBySlug(teamParam, allTeamRows.map(r => r.tag));
    const label = team ? team.name : teamParam;
    if (scopeState.ready && scopeState.paths && scopeState.paths.length === 0) return { team, label, reason: 'empty-scope' };
    if (dataLoading) return { team, label, reason: 'loading' };
    const row = team ? allTeamRows.find(r => r.tag === team.tag) : null;
    return row ? { team, label, row } : { team, label, reason: 'not-found' };
  }, [teamParam, allTeamRows, scopeState.ready, scopeState.paths, dataLoading]);
  // A tag or an old slug in the URL is rewritten to the team's slug (replace:
  // not a Back stop), so what a viewer copies is the legible form.
  useEffect(() => {
    const t = deepLinkedTeam.team;
    if (teamParam && t && t.slug !== teamParam) {
      navigate({ pathname: ROUTES.team(t.slug), search: location.search }, { replace: true });
    }
  }, [teamParam, deepLinkedTeam.team, navigate, location.search]);

  // The Team page's head-to-heads: the same aggregation over the matches
  // between two teams only.
  const aggregateTeams = useCallback(
    fs => getTeamAggregatedData(fs, charMap, capsuleMap, aiStrategies),
    [charMap, capsuleMap, aiStrategies]
  );
  // The opponents it can be cut to (`vs`), for the scope bar's Opponent chip -
  // not itself: a team's tests against itself say nothing about it.
  const teamOpponents = useMemo(() => {
    const r = deepLinkedTeam.row;
    if (!r) return [];
    return Object.entries(r.source.opponentRecords || {})
      .filter(([opp]) => opp && opp !== r.tag)
      .map(([opp, rec]) => ({ tag: opp, wins: rec.wins || 0, losses: rec.losses || 0 }))
      .sort((a, b) => b.wins + b.losses - (a.wins + a.losses) || teamByTag(a.tag).name.localeCompare(teamByTag(b.tag).name));
  }, [deepLinkedTeam.row]);
  const teamVs = teamParam ? readVs(searchParams, teamOpponents.map(o => o.tag)) : null;

  // ---- /matches and /matches/<slug> ------------------------------------------
  // A match is addressed by its file name as a slug (utils/matchSlug.js),
  // resolved against every match path the scope knows, or in the Sandbox
  // against the uploads, so a match link works whatever the scope.
  const matchParam = sandbox
    ? (/^matches\/./.test(sandboxRest || '') ? sandboxRest.slice('matches/'.length) : null)
    : (leagueMatchParam || null);
  const validUploadFiles = useMemo(() => manualFiles.filter(f => !f.error), [manualFiles]);
  const matchSlugIndex = useMemo(() => {
    if (sandbox) return buildMatchSlugIndex(validUploadFiles.map(f => f.name));
    return scopeState.tagsIndex ? buildMatchSlugIndex(Object.keys(scopeState.tagsIndex)) : null;
  }, [sandbox, validUploadFiles, scopeState.tagsIndex]);
  // A match's page, carrying the scope, so Back and the tabs keep it.
  const matchLinkFor = useCallback(path => {
    const key = encodeURIComponent(matchUrlKey(path, matchSlugIndex));
    return `${sandbox ? ROUTES.sandbox : ''}${ROUTES.matches}/${key}${scopeOnlySearch}`;
  }, [matchSlugIndex, sandbox, scopeOnlySearch]);

  // The opened match: the full file (the corpus shards are trimmed), fetched
  // once per match, or the upload itself in the Sandbox.
  const [openedMatch, setOpenedMatch] = useState(null);
  useEffect(() => {
    if (!matchParam) { setOpenedMatch(null); return undefined; }
    if (!matchSlugIndex) { setOpenedMatch({ status: 'loading', label: matchParam }); return undefined; }
    const path = resolveMatchParam(matchParam, matchSlugIndex);
    if (!path) { setOpenedMatch({ status: 'missing', label: matchParam }); return undefined; }
    const name = matchName(path);
    if (sandbox) {
      const f = validUploadFiles.find(x => x.name === path);
      setOpenedMatch(f ? { status: 'ready', label: matchParam, path, name, tags: f.tags || {}, content: f.content } : { status: 'missing', label: matchParam });
      return undefined;
    }
    let alive = true;
    setOpenedMatch(prev => (prev && prev.path === path && prev.status === 'ready' ? prev : { status: 'loading', label: matchParam, path, name }));
    fetch(`${import.meta.env.BASE_URL}BR_Data/${path.split('/').map(encodeURIComponent).join('/')}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(content => { if (alive) setOpenedMatch({ status: 'ready', label: matchParam, path, name, tags: scopeState.tagsIndex[path] || {}, content }); })
      .catch(() => { if (alive) setOpenedMatch({ status: 'error', label: matchParam, path, name }); });
    return () => { alive = false; };
  }, [matchParam, matchSlugIndex, sandbox, validUploadFiles, scopeState.tagsIndex]);
  const matchState = useMemo(() => (openedMatch && openedMatch.status === 'ready'
    ? { ...openedMatch, match: readMatch(openedMatch.content, { charMap, capsuleMap, aiStrategies, mapsMap }) }
    : openedMatch), [openedMatch, charMap, capsuleMap, aiStrategies, mapsMap]);
  // A path or an old spelling in the URL becomes the slug (replace: not a Back stop).
  useEffect(() => {
    if (!matchParam || !matchSlugIndex) return;
    const path = resolveMatchParam(matchParam, matchSlugIndex);
    const key = path && matchUrlKey(path, matchSlugIndex);
    if (key && key !== matchParam) {
      navigate({ pathname: `${sandbox ? ROUTES.sandbox : ''}${ROUTES.match(key)}`, search: location.search }, { replace: true });
    }
  }, [matchParam, matchSlugIndex, sandbox, navigate, location.search]);

  // The list: every match in scope (or every upload), newest first. Home
  // shows the latest week of it.
  // The site-wide filters that are about whole matches apply: Played for,
  // Opponent, Map, and Elite as "a match with an Elite in it" (or none, for
  // "Not an Elite"); and on the Matches list its Character chip, a character
  // in either lineup.
  const listChars = viewType === 'matches' && !performancesView ? readPerfFilters(searchParams).chars : [];
  const listCharKey = listChars.join(',');
  const matchListOf = useCallback(source => {
    let files = source;
    const elite = rowFilters.elite || [];
    if (elite.length === 1) {
      const want = elite[0] === 'yes';
      files = files.filter(f => hasElite(f.content, { charMap, capsuleMap, aiStrategies, mapsMap }) === want);
    }
    let rows = matchRows(files, { charMap, mapsMap, urlKeyFor: p => matchUrlKey(p, matchSlugIndex) });
    const maps = rowFilters.map || [];
    if (maps.length) rows = rows.filter(r => maps.includes(slugifyCharacterName(r.map || 'Unknown')));
    // Uploads carry no team tags: Played for and Opponent read the match's own teams.
    if (sandbox && (forTags.length || vsTags.length)) {
      const tags = r => r.sides.map(sd => sd.tag);
      rows = rows.filter(r => (!forTags.length || tags(r).some(t => forTags.includes(t))) && (!vsTags.length || tags(r).some(t => vsTags.includes(t))));
    }
    return rows;
  }, [sandbox, forTags, vsTags, rowFilters, charMap, capsuleMap, aiStrategies, mapsMap, matchSlugIndex]);
  const listRowsAll = useMemo(() => {
    if ((viewType !== 'matches' && viewType !== 'home') || matchParam) return [];
    return matchListOf(sandbox ? validUploadFiles : (Array.isArray(fileContent) ? fileContent : []).filter(inTeams));
  }, [viewType, matchParam, sandbox, validUploadFiles, fileContent, inTeams, matchListOf]);
  // The Sandbox's bar count: its uploads under the match filters, on every view.
  const sandboxMatchCount = useMemo(() => (sandbox && validUploadFiles.length ? matchListOf(validUploadFiles).length : null),
    [sandbox, validUploadFiles, matchListOf]);
  const listRows = useMemo(
    () => (listChars.length ? listRowsAll.filter(r => r.sides.some(s => s.lineup.some(c => listChars.includes(slugifyCharacterName(c.name))))) : listRowsAll),
    // listChars is re-derived each render; listCharKey is its identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listRowsAll, listCharKey]);

  // The Performances view: every character's every match in scope, one row
  // each. A row opens its Match page with that character's row open.
  const perfRows = useMemo(
    () => (performancesView && !matchParam ? performanceRows(aggregatedData) : []),
    [performancesView, matchParam, aggregatedData]
  );
  const perfLinkFor = useCallback(r => {
    const to = matchLinkFor(r.path);
    return `${to}${to.includes('?') ? '&' : '?'}${openParams(r)}`;
  }, [matchLinkFor]);
  // One character's matches in the Performances view: the Character page's
  // Matches tab links there, keeping its "Played for".
  const performancesLinkFor = useCallback(name => {
    const p = new URLSearchParams(scopeOnlySearch);
    p.set('view', 'performances');
    p.set('char', slugifyCharacterName(name));
    if (forTeam) p.set('for', forTeam.slug);
    return `${ROUTES.matches}?${p.toString()}`;
  }, [scopeOnlySearch, forTeam]);
  // One character's AI strategies on Meta, sorted by Transform, `ai` open: the
  // Character page's Transformations tab links its rows there.
  const aiLinkFor = useCallback((name, ai) => {
    const p = new URLSearchParams(scopeOnlySearch);
    p.set('tab', 'ai');
    p.set('char', slugifyCharacterName(name));
    p.set('sort', 'transform');
    if (ai) p.set('open', ai);
    return `${ROUTES.meta}${prettySearch(p)}`;
  }, [scopeOnlySearch]);
  // Who was on each side of each match, for a fusion-only character's
  // transformation count (utils/transformation.js), on a character's page.
  const onCharacterPage = !!(deepLinkedCharacter && deepLinkedCharacter.character);
  const charLineups = useMemo(
    () => (onCharacterPage ? lineupIndex(aggregatedData, charIdFor) : null),
    [onCharacterPage, aggregatedData, charIdFor]);

  // ---- back buttons ------------------------------------------------------------
  // A detail page goes back where it was opened from (shell/useCameFrom.js),
  // named: "Budokai", "Meta", "Goku (Super)". Opened from a pasted link, it has
  // nowhere to go back to and offers its list instead.
  const cameFrom = useCameFrom();
  const backLabel = useMemo(() => {
    if (!cameFrom) return null;
    const { pathname } = cameFrom;
    if (isSandboxPath(pathname)) return 'Sandbox';
    const seg = decodeURIComponent(pathname.split('/').filter(Boolean)[1] || '');
    switch (viewForPath(pathname)) {
      case 'teams': return seg ? (teamBySlug(seg, [])?.name || seg) : 'Teams';
      case 'aggregated': return seg ? (charSlugIndex.idToName.get(resolveCharacterParam(seg, charSlugIndex)) || seg) : 'Characters';
      case 'meta': return 'Meta';
      case 'matches': {
        if (!seg) return 'Matches';
        const path = matchSlugIndex && resolveMatchParam(seg, matchSlugIndex);
        return path ? matchName(path) : seg;
      }
      default: return 'Home';
    }
  }, [cameFrom, charSlugIndex, matchSlugIndex]);
  const goBack = useCallback(fallback => (cameFrom ? navigate(-1) : navigate(fallback)), [cameFrom, navigate]);

  // In the Sandbox the scope bar says whose data this is instead of offering a scope.
  const validUploads = manualFiles.filter(f => !f.error).length;
  const uploadsLabel = validUploads
    ? `Your uploaded files (${validUploads}). Not league data, and not saved anywhere.`
    : 'Sandbox: upload battle-result files below to see them in every view.';

  // The page's own chips in the scope bar. Characters has one: Position
  // (`pos` in the URL), multi-select - "Starter, Middle" pools both positions'
  // matches.
  const updateQuery = useQueryUpdate();

  // Meta's Builds tab: every build in scope, computed once for its table and
  // its chips (Uses floor, Character, AI strategy, Capsule). ~240ms over the
  // whole corpus, so only on /meta. The Sandbox's few uploads rarely reuse a
  // build five times, so its floor starts at "any number".
  const metaBuilds = useMemo(
    () => (viewType === 'meta' ? leagueBuilds(aggregatedData, charMap) : []),
    [viewType, aggregatedData, charMap]
  );
  const buildFloor = sandbox ? 1 : DEFAULT_FLOOR;
  const buildLinkFor = useCallback(b => {
    const to = characterLinkFor(b.name);
    return to ? `${to}${to.includes('?') ? '&' : '?'}build=${b.code}` : null;
  }, [characterLinkFor]);
  // The chips that read the query string rebuild when it changes.
  const chipParamKey = viewType === 'meta' || viewType === 'matches' || viewType === 'aggregated' ? searchParams.toString() : '';

  const pageChips = useMemo(() => {
    if (viewType === 'meta') {
      const tab = readMetaTab(searchParams);
      // AI strategy is a site-wide filter now (rowFilters.js), not a Meta chip.
      if (tab === 'builds') return buildChips({ builds: metaBuilds, filters: readBuildFilters(searchParams, buildFloor), update: updateQuery, idFor: charIdFor, defaultFloor: buildFloor }).filter(c => c.id !== 'ai');
      if (tab === 'ai') return aiChips({ aggregated: aggregatedData, filters: readAiFilters(searchParams), update: updateQuery, idFor: charIdFor });
      return capsuleChips({ aggregated: aggregatedData, filters: readCapsuleFilters(searchParams), update: updateQuery, idFor: charIdFor }).filter(c => c.id !== 'ai');
    }
    if (viewType === 'matches' && !performancesView) {
      // Character in either lineup: the Performances chip's list, one entry per match a character played.
      const seen = [];
      for (const r of listRowsAll) {
        const names = new Set(r.sides.flatMap(s => s.lineup.map(c => c.name)));
        for (const name of names) seen.push({ name, charSlug: slugifyCharacterName(name) });
      }
      return performanceChips({ rows: seen, filters: readPerfFilters(searchParams), update: updateQuery, idFor: charIdFor })
        .filter(c => c.id === 'char').map(c => ({ ...c, name: 'Character', allLabel: 'Any character',
          note: 'Matches with the character in either lineup. Numbers are matches.' }));
    }
    if (viewType === 'matches') {
      return perfRows.length
        ? performanceChips({ rows: perfRows, filters: readPerfFilters(searchParams), update: updateQuery, idFor: charIdFor }).filter(c => c.id === 'char')
        : [];
    }
    if (viewType === 'teams' && teamParam) {
      if (!teamOpponents.length) return [];
      const vsName = teamVs ? teamByTag(teamVs).name : null;
      return [{
        id: 'vs',
        name: 'Opponent',
        multi: false,
        selected: teamVs ? teamByTag(teamVs).slug : '',
        set: !!teamVs,
        label: vsName ? `vs ${vsName}` : 'Opponent',
        search: teamOpponents.length > 8,
        options: [
          { v: '', l: 'All opponents' },
          ...teamOpponents.map(o => ({
            v: teamByTag(o.tag).slug, l: teamByTag(o.tag).name, cnt: `${o.wins}–${o.losses}`,
            img: <TeamLogo tag={o.tag} size={18} rounded={4} />,
          })),
        ],
        onChange: v => updateQuery(p => { if (v) p.set('vs', v); else p.delete('vs'); }),
      }];
    }
    // The Characters page: Tier, Fighting style, Can transform (characters/characterFilters.js).
    if (viewType === 'aggregated' && !charParam) {
      return characterChips({ rows: aggregatedData, filters: readCharFilters(searchParams), update: updateQuery, idFor: charIdFor });
    }
    // Played for and Position, once this page's chips, are site-wide filters now.
    return [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sandbox, viewType, updateQuery, metaBuilds, chipParamKey, buildFloor, charIdFor,
    teamParam, teamOpponents, teamVs, aggregatedData, perfRows, charParam, listRowsAll, performancesView]);

  // ---- the filter bar's filters --------------------------------------------
  // Which matches (the scope), Teams and Which performances (rowFilters.js),
  // then the page's own. `applies` says whether this page uses one: a filter
  // it does not use stays set and listed, faded, for the pages that do.
  const matchPage = viewType === 'matches' && !!matchParam;
  const appliesHere = useCallback(key => {
    if (matchPage) return false;
    if (key === MIN_KEY && (charParam || metaTabNow === 'builds')) return false;
    if (viewType === 'teams') return teamParam ? key === 'vs' : key === 'for' || key === 'vs';
    if (viewType === 'matches' && !performancesView) return key === 'for' || key === 'vs' || key === 'map' || key === 'elite';
    return true;
  }, [matchPage, viewType, teamParam, performancesView, charParam, metaTabNow]);
  // The pages' "From ..." line: the scope, then the filters this page uses.
  const dataScopeLabel = useMemo(() => {
    const used = Object.fromEntries(Object.entries(rowFilters).filter(([k]) => appliesHere(k)));
    const rows = describeRowFilters(used);
    if (sandbox) {
      const n = manualFiles.filter(f => !f.error).length;
      return `your uploads${rows ? `, ${rows}` : ''} (${n} match${n === 1 ? '' : 'es'})`;
    }
    const scope = describeScope(scopeState.scope) + (rows ? `, ${rows}` : '');
    const matchCount = Array.isArray(fileContent) ? fileContent.length : null;
    return matchCount ? `${scope} (${matchCount.toLocaleString('en-US')} matches)` : scope;
  }, [sandbox, manualFiles, scopeState.scope, fileContent, rowFilters, appliesHere]);
  const filterChips = useMemo(() => {
    if (sandbox && !validUploads) return [];
    const counting = rawAggregated.length ? rawAggregated : null;
    const ctx = { mapsMap };
    // Without character rows (the Teams and Matches lists), the teams count matches.
    const teamCounts = !counting && scopeState.tagsIndex ? valueCounts(scopeState.tagsIndex, scopeState.scope, 'team') : null;
    const rows = ROW_DIMS.map(d => {
      const selected = rowFilters[d.key] || [];
      const isTeam = d.key === 'for' || d.key === 'vs';
      let options;
      if (counting) options = rowOptions(counting, rowFilters, d.key, ctx, rowSkip);
      else if (isTeam && teamCounts) options = [...teamCounts].map(([tag, n]) => ({ v: teamByTag(tag).slug, l: teamByTag(tag).name, n }))
        .sort((a, b) => a.l.localeCompare(b.l));
      else if (d.fixed) options = d.fixed.map(v => ({ v, l: d.label(v) }));
      else options = selected.map(v => ({ v, l: d.label(v) }));
      return {
        id: d.key,
        name: d.name,
        group: isTeam ? 'teams' : 'performances',
        multi: true,
        search: d.search,
        selected,
        set: selected.length > 0,
        label: multiLabel(d.name, selected, d.label),
        allLabel: d.all,
        options: options.map(o => ({
          v: o.v, l: o.l, cnt: o.n !== undefined ? o.n.toLocaleString('en-US') : undefined, dis: o.n === 0,
          img: isTeam ? <TeamLogo tag={teamBySlug(o.v, [])?.tag || o.v} size={18} rounded={4} /> : undefined,
        })),
        note: counting ? 'Numbers are performances: one character in one match.'
          : isTeam ? 'Numbers are matches.' : (options.length ? null : 'Open a page that lists characters to pick from every value.'),
        applies: appliesHere(d.key),
        onChange: next => updateQuery(p => {
          const keep = [...new Set(next.map(String))];
          if (keep.length && !(d.fixed && keep.length === d.fixed.length)) p.set(d.key, keep.join(',')); else p.delete(d.key);
        }),
      };
    });
    // Matches played: one floor, after the performance filters.
    // On Meta's AI strategies and Capsules it counts each row's uses ("Uses: 20+"; the tabs apply it).
    const usesFloor = metaTabNow === 'ai' || metaTabNow === 'capsules';
    const charsAt = n => (counting && !usesFloor ? `${cutRows.filter(r => tierMatchCount(r) >= n).length.toLocaleString('en-US')} characters` : undefined);
    rows.push({
      id: MIN_KEY,
      name: usesFloor ? 'Uses' : 'Matches played',
      group: 'performances',
      multi: false,
      selected: matchFloor > 1 ? String(matchFloor) : '',
      set: matchFloor > 1,
      label: matchFloor > 1 ? `${matchFloor}+` : 'Any number',
      options: [
        { v: '', l: 'Any number', cnt: charsAt(1) },
        ...[...new Set([...MIN_STEPS, ...(matchFloor > 1 ? [matchFloor] : [])])].sort((a, b) => a - b)
          .map(n => ({ v: String(n), l: `${n}+ ${usesFloor ? 'uses' : 'matches'}`, cnt: charsAt(n) })),
      ],
      note: usesFloor
        ? `Only ${metaTabNow === 'ai' ? 'AI strategies' : 'capsules'} used at least this many times, counted after the other filters. On the Characters page it counts each character's matches.`
        : metaTabNow === 'builds'
          ? "Builds have their own Uses filter, under This page. Elsewhere this counts each character's matches."
          : "Only characters with at least this many matches, counted after the other filters. On Meta's AI strategies and Capsules it counts their uses.",
      applies: appliesHere(MIN_KEY),
      onChange: v => updateQuery(p => { if (Number(v) > 1) p.set(MIN_KEY, String(v)); else p.delete(MIN_KEY); }),
    });
    // The Team page has its own Opponent list, with each opponent's record.
    const pageVs = pageChips.find(c => c.id === 'vs');
    const withVs = pageVs ? rows.map(c => (c.id === 'vs' ? { ...pageVs, group: 'teams', applies: true } : c)) : rows;
    return [
      // The Sandbox has no match scope: its matches are the uploads.
      ...(sandbox ? [] : scopeChips(scopeState).map(c => ({ ...c, applies: !matchPage }))),
      ...withVs,
      ...pageChips.filter(c => c.id !== 'vs').map(c => ({ ...c, group: 'page' })),
    ];
  }, [sandbox, validUploads, rawAggregated, cutRows, matchFloor, metaTabNow, mapsMap, scopeState, rowFilters, rowSkip, appliesHere, matchPage, pageChips, updateQuery]);

  // Clear all: every filter off, the match scope included (every match ever
  // played, `scope=all`), not back to the default. Meta's Uses floor starts set,
  // so it is written as "any number".
  const clearAllFilters = useCallback(() => updateQuery(p => {
    for (const k of [...SCOPE_KEYS, ...ROW_KEYS, ...PAGE_FILTER_KEYS, 'team']) p.delete(k);
    if (!sandbox) p.set(ALL_MARKER, 'all');
    if (viewType === 'meta' && readMetaTab(p) === 'builds') p.set('uses', '1');
  }), [updateQuery, viewType, sandbox]);

  // The bar's count: the scope's matches, narrowed to Played for and Opponent.
  // The Map filter too, once the matches are in (the tag index has no maps), as
  // the Matches list counts them; until then the count leaves it out.
  const barMatchCount = useMemo(() => {
    // The Sandbox counts its uploads, narrowed by the match filters as its Matches list is.
    if (sandbox) return sandboxMatchCount;
    if (!scopeState.paths) return null;
    // The Matches list counts Elite as a match filter: its rows are the count.
    if (viewType === 'matches' && !performancesView && !matchParam && (rowFilters.elite || []).length === 1 && Array.isArray(fileContent) && fileContent.length) return listRowsAll.length;
    const maps = rowFilters.map || [];
    if (maps.length && Array.isArray(fileContent) && fileContent.length) {
      return fileContent.filter(inTeams).filter(f => {
        const bd = !f.error && battleDataOf(f.content);
        return bd && maps.includes(slugifyCharacterName((bd.mapId && mapsMap[bd.mapId]) || 'Unknown'));
      }).length;
    }
    if (!forTags.length && !vsTags.length) return scopeState.paths.length;
    return scopeState.paths.filter(p => inTeams({ name: p })).length;
  }, [sandbox, sandboxMatchCount, scopeState.paths, forTags, vsTags, inTeams, rowFilters, fileContent, mapsMap, viewType, performancesView, matchParam, listRowsAll]);

  // New uploads join the set; a file of the same name replaces its old copy.
  const processFiles = (files) => {
    Promise.all(files.map(file => {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const content = JSON.parse(e.target.result);
            resolve({ name: file.name, content, tags: extractTagsFromMatchFile(content) });
          } catch (error) {
            resolve({ name: file.name, error: 'Invalid JSON file' });
          }
        };
        reader.readAsText(file);
      });
    })).then(results => {
      const names = new Set(results.map(f => f.name));
      const merged = [...manualFiles.filter(f => !names.has(f.name)), ...results];
      setManualFiles(merged);
      // A first single file opens as its match; more stay on the view in hand,
      // whose list or figures now cover them.
      const valid = merged.filter(f => !f.error);
      if (valid.length === 1) navigate(`${ROUTES.sandbox}${ROUTES.match(matchSlug(valid[0].name))}`);
    });
  };

  // Opening a match (a Team page's lineups and matches, a character's recent
  // matches, the Performances table) goes to its Match page.
  const handleNavigateToMatch = useCallback(fileName => {
    if (fileName) navigate(matchLinkFor(fileName));
  }, [navigate, matchLinkFor]);

  // The full workbook, from the scope bar's Excel button on any page. The views
  // that aggregate have the rows already; elsewhere (Home, Teams, Matches) they
  // are computed from the same matches on demand.
  const handleExcelExport = async () => {
    try {
      // The rows before the Matches played floor: the character sheets take it
      // as a floor on characters, the AI Strategies and Capsules sheets on
      // their own uses, as the pages do.
      let pooled = cutRows;
      if (!pooled.length) {
        const files = sandbox
          ? manualFiles.filter(f => !f.error)
          : (Array.isArray(fileContent) ? fileContent : []);
        pooled = getAggregatedCharacterData(files, charMap, capsuleMap, aiStrategies, mapsMap);
        pooled = cutAggregated(pooled, rowFilters, { charMap, mapsMap });
      }
      const floorOn = !charParam;
      const rows = floorOn ? atLeastMatches(pooled, matchFloor) : pooled;
      if (!rows.length) { alert('There is no match data in this scope to export.'); return; }
      const characterData = prepareCharacterAveragesData(rows);
      const matchData = prepareMatchDetailsData(rows);
      // The transformation columns' rules need who was on each side (utils/transformation.js).
      const transformCtx = { idFor: charIdFor, lineups: lineupIndex(rows, charIdFor) };
      
      const result = await exportToExcel(characterData, matchData, {
        filename: `DBSZ_Analysis_${new Date().toISOString().split('T')[0]}.xlsx`,
        includeCharacterAverages: true,
        includeMatchDetails: true,
        includeFormatting: true,
        transformCtx,
        extraSheets: workbookSheets(rows, charMap, transformCtx, { pooled, minUses: floorOn ? matchFloor : 1 }),
      });
      
      if (result.success) {
        console.log('Excel export successful:', result.filename);
      } else {
        console.error('Excel export failed:', result.error);
        alert(`Export failed: ${result.error}`);
      }
    } catch (error) {
      console.error('Export error:', error);
      alert(`Export failed: ${error.message}`);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900">
      <NavBar
        current="analyzer"
        title="Battle Result Analyzer"
      />
      {/* The shell: section tabs, then the one-line scope bar every page shares. */}
      <TabRow active={sandbox ? 'sandbox' : viewType} search={scopeOnlySearch} />
      <ScopeBar
        filters={filterChips}
        onClearAll={clearAllFilters}
        matchCount={barMatchCount}
        onExcel={sandbox && !validUploads ? null : handleExcelExport}
        uploads={sandbox && !validUploads ? uploadsLabel : null}
        emptyText={sandbox ? 'No filters: every uploaded match. Not league data, and not saved anywhere.' : undefined}
      />
      {/* The page column: the same gutter and max-width as the tab row and scope bar. */}
      <div className="px-4 sm:px-6 pt-3 sm:pt-4 pb-16">
      <div className="max-w-page mx-auto">
        {/* The Sandbox's uploads and its views over them. */}
        {mode === 'manual' && (
          <SandboxPanel files={manualFiles} onAdd={processFiles} view={viewType} matchLinkFor={matchLinkFor} search={scopeOnlySearch}
            onRemove={name => setManualFiles(prev => prev.filter(f => f.name !== name))}
            onClear={() => setManualFiles([])} />
        )}

        {/* Character detail page - /characters/<name-slug> */}
        {deepLinkedCharacter && (
          <CharacterPage
            character={deepLinkedCharacter.character}
            missingLabel={deepLinkedCharacter.label}
            reason={deepLinkedCharacter.reason}
            rank={deepLinkedCharacter.rank}
            totalInScope={deepLinkedCharacter.totalInScope}
            scopeLabel={forTeam ? `${dataScopeLabel}, playing for ${forTeam.name}` : dataScopeLabel}
            onBack={() => goBack(sandbox ? `${ROUTES.sandbox}${ROUTES.characters}${scopeOnlySearch}` : ROUTES.characters + scopeSearch)}
            backLabel={backLabel}
            portraitId={deepLinkedCharacter.id || charIdFor(deepLinkedCharacter.label)}
            matchLinkFor={perfLinkFor}
            // Not in the Sandbox: its Performances chips are hidden, so the
            // character filter would be invisible there.
            performancesLink={sandbox || !deepLinkedCharacter.character ? null : performancesLinkFor(deepLinkedCharacter.character.name)}
            aiLinkFor={sandbox || !deepLinkedCharacter.character ? null : ai => aiLinkFor(deepLinkedCharacter.character.name, ai)}
            lineups={charLineups}
            shareable={!sandbox}
            charMap={charMap}
            teamsRow={deepLinkedCharacter.teamsRow || null}
          />
        )}

        {/* League pages: Home (the tier list, the boards, the latest results) and
            Characters (table or tier list) - pages/HomePage.jsx, pages/CharactersPage.jsx. */}
        {!sandbox && viewType === 'home' && (
          <HomePage aggregated={aggregatedData} charMap={charMap} idFor={charIdFor} linkFor={characterLinkFor}
            search={scopeOnlySearch} matches={listRows} matchLinkFor={r => matchLinkFor(r.path)} loading={dataLoading} />
        )}
        {!deepLinkedCharacter && viewType === 'aggregated' && (!sandbox || manualFiles.some(f => !f.error)) && (
          <CharactersPage aggregated={aggregatedData} charMap={charMap} idFor={charIdFor} linkFor={characterLinkFor}
            loading={dataLoading} />
        )}

        {/* Meta: Builds, AI strategies and Capsules (pages/MetaPage.jsx). */}
        {viewType === 'meta' && (!sandbox || manualFiles.some(f => !f.error)) && (
          <MetaPage builds={metaBuilds} aggregated={aggregatedData} charMap={charMap} idFor={charIdFor}
            buildLinkFor={buildLinkFor} characterLinkFor={characterLinkFor} defaultFloor={buildFloor} loading={dataLoading} />
        )}

        {/* Matches (pages/MatchesPage.jsx) and one match (pages/MatchPage.jsx). */}
        {viewType === 'matches' && !matchParam && (!sandbox || validUploadFiles.length > 0) && (
          <MatchesPage rows={listRows} linkFor={r => matchLinkFor(r.path)} loading={dataLoading}
            perf={{ rows: perfRows, linkFor: perfLinkFor, idFor: charIdFor }} />
        )}
        {viewType === 'matches' && matchParam && (
          <MatchPage state={matchState} charMap={charMap} characterLinkFor={characterLinkFor} teamLinkFor={teamLinkFor} shareable={!sandbox}
            onBack={() => goBack(sandbox ? ROUTES.sandbox + scopeOnlySearch : ROUTES.matches + scopeOnlySearch)} backLabel={backLabel} />
        )}

        {/* Teams (pages/TeamsPage.jsx) and one team (pages/TeamPage.jsx). */}
        {viewType === 'teams' && !teamParam && (!sandbox || manualFiles.some(f => !f.error)) && (
          <TeamsPage rows={listTeamRows} linkFor={teamLinkFor} loading={dataLoading} />
        )}
        {viewType === 'teams' && teamParam && !sandbox && (
          <TeamPage team={deepLinkedTeam.team} row={deepLinkedTeam.row} reason={deepLinkedTeam.reason} label={deepLinkedTeam.label}
            allRows={allTeamRows} characters={aggregatedData} scopeLabel={dataScopeLabel}
            files={Array.isArray(fileContent) ? fileContent : []} aggregate={aggregateTeams}
            idFor={charIdFor} linkFor={characterLinkFor} teamLinkFor={teamLinkFor}
            onOpenMatch={handleNavigateToMatch} onBack={() => goBack(ROUTES.teams + scopeOnlySearch)} backLabel={backLabel} />
        )}

        {/* Error Display */}
        {fileContent?.error && (
          <div className="rounded-[10px] border border-solid p-6 bg-shell-panel border-gray-700">
            <div className="flex items-center gap-3 text-red-400">
              <Shield className="w-8 h-8" />
              <div>
                <h3 className="text-xl font-bold">Error Loading File</h3>
                <p className="text-gray-300">{fileContent.error}</p>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
  return null;
}


