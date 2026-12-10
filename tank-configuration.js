const COMMUNITY_SPECIES = Object.freeze([
  'blue',
  'redtail',
  'cardinal',
  'gold',
  'blueShrimp',
  'crystal',
  'glassCat',
]);

const ALL_COMMUNITY_SPECIES = Object.freeze([
  ...COMMUNITY_SPECIES,
  'cory',
  'loach',
]);

const RESIDENT_GROUPS = Object.freeze({
  'blue,redtail,cardinal': Object.freeze(['blue', 'redtail', 'cardinal']),
  'gold,blueShrimp,crystal': Object.freeze(['gold', 'blueShrimp', 'crystal']),
});

export function createTankConfiguration(options = {}) {
  let selectedSpecies = new Set(ALL_COMMUNITY_SPECIES);
  let savedCommunity = new Set(ALL_COMMUNITY_SPECIES);
  let reefMode = false;
  let savedFreshTheme = options.initialTheme ?? 'classic';
  let feedKind = 'pellet';
  let allowedFeedKinds = new Set(['pellet', 'sinking']);
  let residents = 'community';

  function isFixedResidents() {
    return selectedSpecies.has('puffer') || reefMode;
  }

  function computeSelectState(keys) {
    const n = keys.filter(k => selectedSpecies.has(k)).length;
    return {
      checked: n === keys.length,
      indeterminate: n > 0 && n < keys.length,
    };
  }

  function buildState(themeToApply = null, changed = false) {
    const fixedResidents = isFixedResidents();
    const tankConfiguration = reefMode
      ? 'reef'
      : selectedSpecies.has('puffer')
      ? 'puffer'
      : 'community';

    const groupSelectStates = {};
    for (const [groupKey, keys] of Object.entries(RESIDENT_GROUPS)) {
      groupSelectStates[groupKey] = computeSelectState(keys);
    }

    return {
      tankConfiguration,
      residents: reefMode ? 'reef' : residents,
      reefMode,
      selectedSpecies: [...selectedSpecies],
      allowedFeedKinds: [...allowedFeedKinds],
      feedKind,
      fixedResidents,
      fixedResidentsLabel: reefMode ? '居民 · 小丑魚 2 尾 · 珊瑚' : '居民 · 巧克力娃娃 4 尾',
      residentSummary: selectedSpecies.has('puffer')
        ? '居民 · 巧克力娃娃 4 尾'
        : `居民 · 已選 ${selectedSpecies.size} 種`,
      selectAllState: computeSelectState(ALL_COMMUNITY_SPECIES),
      groupSelectStates,
      statusMessage: selectedSpecies.size ? '居民已更新' : '勾選居民，開始佈置',
      themeToApply,
      changed,
    };
  }

  function syncDerivedState() {
    const allowed = new Set();
    if (selectedSpecies.has('reef')) allowed.add('pellet');
    if ([...selectedSpecies].some(k => COMMUNITY_SPECIES.includes(k))) allowed.add('pellet');
    if (selectedSpecies.has('cory') || selectedSpecies.has('loach')) allowed.add('sinking');
    if (selectedSpecies.has('puffer')) allowed.add('bloodworm');
    allowedFeedKinds = allowed;
    if (!allowed.has(feedKind)) feedKind = [...allowed][0] || 'pellet';
    residents = selectedSpecies.size === 1 && selectedSpecies.has('puffer') ? 'puffer' : 'community';
  }

  function setConfiguration(config, { currentTheme } = {}) {
    if (!isFixedResidents()) {
      savedCommunity = new Set(selectedSpecies);
    }
    const wasReef = reefMode;
    reefMode = config === 'reef';
    let themeToApply = null;
    if (reefMode && !wasReef) {
      if (currentTheme !== undefined) savedFreshTheme = currentTheme;
      themeToApply = 'classic';
    }
    if (!reefMode && wasReef) {
      themeToApply = savedFreshTheme;
    }
    selectedSpecies =
      config === 'reef'
        ? new Set(['reef'])
        : config === 'puffer'
        ? new Set(['puffer'])
        : config === 'cory'
        ? new Set(ALL_COMMUNITY_SPECIES)
        : new Set(savedCommunity);
    feedKind = config === 'puffer' ? 'bloodworm' : config === 'cory' ? 'sinking' : 'pellet';
    syncDerivedState();
    return buildState(themeToApply, true);
  }

  function toggleSpecies(key, checked, { currentTheme } = {}) {
    if (key === 'puffer') {
      return setConfiguration(checked ? 'puffer' : 'community', { currentTheme });
    }
    if (isFixedResidents()) return buildState(null, false);
    if (checked) selectedSpecies.add(key);
    else selectedSpecies.delete(key);
    savedCommunity = new Set(selectedSpecies);
    syncDerivedState();
    return buildState(null, true);
  }

  function selectGroup(keys, checked) {
    if (isFixedResidents()) return buildState(null, false);
    for (const key of keys) {
      if (checked) selectedSpecies.add(key);
      else selectedSpecies.delete(key);
    }
    savedCommunity = new Set(selectedSpecies);
    syncDerivedState();
    return buildState(null, true);
  }

  function selectAll(checked) {
    return selectGroup(ALL_COMMUNITY_SPECIES, checked);
  }

  function setFeedKind(kind) {
    feedKind = ['bloodworm', 'sinking'].includes(kind) ? kind : 'pellet';
    return feedKind;
  }

  function getState() {
    return buildState(null, false);
  }

  function isSpeciesSelected(key) {
    return selectedSpecies.has(key);
  }

  return {
    setConfiguration,
    toggleSpecies,
    selectGroup,
    selectAll,
    setFeedKind,
    getState,
    isSpeciesSelected,
  };
}
