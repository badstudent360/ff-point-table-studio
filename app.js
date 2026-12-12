/* =====================================
   FREE FIRE POINT TABLE STUDIO
   FULL UPDATED JAVASCRIPT
   - Home Page + Sidebar (1. Normal Tour Setup, 2. Champion Rush Tour Setup, 3. About Us)
   - Normal Tour (8 Matches + Overall + Top 3 Poster)
   - Champion Rush Tour (10 Matches + Rush Overall + Rush Top 3 + Just Champion Poster)
   - Teams reaching Target Points are marked ELIGIBLE
   - First ELIGIBLE team to win BOOYAH! after reaching Target Points becomes Champion
   - Frequent jagged electric lightning FX + Instant Web <-> Live Stream Auto-Sync
===================================== */

const DEFAULT_PLACEMENT = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0];

/* The 3 files (index.html, app.js, style.css) must always be replaced TOGETHER.
   index.html carries the same version number in <html data-app-version="...">. */
const APP_VERSION = "2026-12-12.3";

const SAMPLE_NAMES = [
  "TEAM HOTSHOT",
  "HOUSE OF BLOOD",
  "TEAM TG",
  "TEAM 06",
  "NO CHANCE ES",
  "AVENGERS",
  "DEMONS PRIDE",
  "INFINITY PK",
  "EAGLE GANG",
  "MAKE YOU CRY",
  "SPYWARE",
  "NO LIMITS"
];

const COUNTRY_LIST = [
  ["BD", "🇧🇩", "Bangladesh"],
  ["IN", "🇮🇳", "India"],
  ["ID", "🇮🇩", "Indonesia"],
  ["TH", "🇹🇭", "Thailand"],
  ["BR", "🇧🇷", "Brazil"],
  ["MY", "🇲🇾", "Malaysia"],
  ["VN", "🇻🇳", "Vietnam"],
  ["MX", "🇲🇽", "Mexico"],
  ["SG", "🇸🇬", "Singapore"],
  ["PH", "🇵🇭", "Philippines"],
  ["PK", "🇵🇰", "Pakistan"],
  ["NP", "🇳🇵", "Nepal"]
];

const COUNTRIES = [
  { code: "", label: "FLAG" },
  ...COUNTRY_LIST.map(([code, emoji, name]) => ({
    code,
    label: `${emoji} ${code} (${name})`
  }))
];

const COUNTRY_EMOJI = Object.fromEntries(
  COUNTRY_LIST.map(([code, emoji]) => [code, emoji])
);

/* =====================================
   TOURNAMENT SLOTS (5 separate tournaments)
   Every slot has its own saved data (Normal Tour + Champion Rush),
   its own name and logo. Nothing is shared between slots.
===================================== */
const LEGACY_STORAGE_KEY = "ffPointTableStudio"; // old single-tournament save
const SLOT_COUNT = 5;
const META_KEY = "ffpts:meta";      // { "1": { name, logo }, ... }  names + logos only
const TS_KEY = "ffpts:ts";          // { "1": lastSavedMs, ... }
const ACTIVE_KEY = "ffpts:active";  // last opened slot number

let currentSlot = null;             // slot that is open right now (1..5)

function slotKey(n) {
  return `ffpts:t${n}`;
}

function currentStorageKey() {
  return currentSlot ? slotKey(currentSlot) : null;
}

const $ = id => document.getElementById(id);

const blankMatch = () =>
  Array.from({ length: 12 }, () => ({
    position: "",
    kills: 0
  }));

const defaultTeamsPoster = () => ({
  title: "PARTICIPANT TEAMS",
  line1: "",
  line2: ""
});

const defaultTeams = () =>
  Array.from({ length: 12 }, (_, i) => ({
    name: `TEAM ${String(i + 1).padStart(2, "0")}`,
    country: "",
    logo: "",
    photo: ""
  }));

/* Champion Rush has its OWN branding + teams (separate from Normal Tour) */
const defaultRush = () => ({
  tournamentName: "FREE FIRE CHAMPIONSHIP",
  stageName: "CHAMPION RUSH • 10 MATCHES",
  organizationName: "YOUR ESPORTS ORGANIZATION",
  tournamentLogo: "",
  orgLogo: "",
  posterBackground: "",
  teams: defaultTeams(),
  teamsPoster: defaultTeamsPoster()
});

const defaultState = () => ({
  tournamentName: "FREE FIRE CHAMPIONSHIP",
  stageName: "GRAND FINALS • 8 MATCHES",
  organizationName: "YOUR ESPORTS ORGANIZATION",

  tournamentLogo: "",
  orgLogo: "",
  posterBackground: "",

  killValue: 1,
  placement: [...DEFAULT_PLACEMENT],
  rushTargetPoints: 80,

  teams: defaultTeams(),

  teamsPoster: defaultTeamsPoster(),

  rush: defaultRush(),

  matches: Array.from({ length: 8 }, blankMatch),
  rushMatches: Array.from({ length: 10 }, blankMatch)
});

let state = defaultState();
let currentMatch = 0;
let currentRushMatch = 0;
let activeHomeTab = "normal";
let activeMode = "normal"; // "normal" | "rush" (decides header logo)
let saveTimer = null;
let storageWarned = false;


/* =====================================
   STATE VALIDATION
===================================== */

function normalizeMatchesArray(sourceMatches, matchCount) {
  return Array.from({ length: matchCount }, (_, matchIndex) => {
    const savedMatch = sourceMatches?.[matchIndex];

    return Array.from({ length: 12 }, (_, teamIndex) => {
      const row = savedMatch?.[teamIndex] || {};

      return {
        position: (() => {
          const p = Number(row.position);
          return row.position === "" || row.position == null ||
            !Number.isInteger(p) || p < 1 || p > 12
            ? ""
            : p;
        })(),
        kills: Math.max(0, Number(row.kills) || 0)
      };
    });
  });
}

function normalizeTeamsPoster(source, fallback) {
  return {
    title: String(source?.title ?? fallback.title),
    line1: String(source?.line1 ?? ""),
    line2: String(source?.line2 ?? "")
  };
}

function normalizeTeamList(source, fallback) {
  return Array.from({ length: 12 }, (_, i) => {
    const team = source?.[i] || fallback[i];

    return {
      name: String(team?.name ?? fallback[i].name),
      country:
        typeof team?.country === "string" && COUNTRY_EMOJI[team.country]
          ? team.country
          : "",
      logo: typeof team?.logo === "string" ? team.logo : "",
      photo: typeof team?.photo === "string" ? team.photo : ""
    };
  });
}

function normalizeState(data) {
  const base = defaultState();

  if (!data || typeof data !== "object") {
    return base;
  }

  const result = { ...base, ...data };

  result.placement = Array.from(
    { length: 12 },
    (_, i) => Number(data.placement?.[i] ?? base.placement[i]) || 0
  );

  result.teams = normalizeTeamList(data.teams, base.teams);
  result.teamsPoster = normalizeTeamsPoster(data.teamsPoster, base.teamsPoster);

  result.matches = normalizeMatchesArray(data.matches, 8);
  result.rushMatches = normalizeMatchesArray(data.rushMatches, 10);

  // Champion Rush own branding + teams.
  // Old saves (no data.rush): copy names/country/text only (no images) so nothing starts empty.
  const rb = base.rush;
  const rushSrc =
    data.rush && typeof data.rush === "object"
      ? data.rush
      : {
          tournamentName: data.tournamentName,
          organizationName: data.organizationName,
          teams: (Array.isArray(data.teams) ? data.teams : []).map(t => ({
            name: t?.name,
            country: t?.country
          }))
        };

  result.rush = {
    tournamentName: String(rushSrc.tournamentName || rb.tournamentName),
    stageName: String(rushSrc.stageName || rb.stageName),
    organizationName: String(rushSrc.organizationName || rb.organizationName),
    tournamentLogo: typeof rushSrc.tournamentLogo === "string" ? rushSrc.tournamentLogo : "",
    orgLogo: typeof rushSrc.orgLogo === "string" ? rushSrc.orgLogo : "",
    posterBackground: typeof rushSrc.posterBackground === "string" ? rushSrc.posterBackground : "",
    teams: normalizeTeamList(rushSrc.teams, rb.teams),
    teamsPoster: normalizeTeamsPoster(rushSrc.teamsPoster, rb.teamsPoster)
  };

  result.killValue = Math.max(0, Number(result.killValue) || 0);
  result.rushTargetPoints = Math.max(1, Number(result.rushTargetPoints) || base.rushTargetPoints);

  result.tournamentName = String(result.tournamentName || base.tournamentName);
  result.stageName = String(result.stageName || base.stageName);
  result.organizationName = String(result.organizationName || base.organizationName);

  result.tournamentLogo = typeof result.tournamentLogo === "string" ? result.tournamentLogo : "";
  result.orgLogo = typeof result.orgLogo === "string" ? result.orgLogo : "";
  result.posterBackground = typeof result.posterBackground === "string" ? result.posterBackground : "";

  return result;
}


/* =====================================
   LOAD & SAVE
===================================== */

function load() {
  const key = currentStorageKey();

  if (!key) {
    state = defaultState();
    return;
  }

  try {
    const saved = localStorage.getItem(key);
    state = saved ? normalizeState(JSON.parse(saved)) : defaultState();
  } catch (error) {
    console.error("Could not load saved data:", error);
    state = defaultState();
  }
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = null;

  // no tournament open (picker screen): nothing to save
  if (!currentSlot) return false;

  try {
    localStorage.setItem(currentStorageKey(), JSON.stringify(state));
    touchSlotTimestamp(currentSlot);
    broadcastStateUpdate();

    storageWarned = false;

    if ($("saveState")) {
      $("saveState").textContent = "● AUTO-SAVED";

      setTimeout(() => {
        if ($("saveState")) {
          $("saveState").textContent = "● LOCAL AUTO-SAVE";
        }
      }, 900);
    }

    return true;
  } catch (error) {
    console.error("Could not save data:", error);

    if ($("saveState")) {
      $("saveState").textContent = "● SAVE FAILED";
    }

    if (!storageWarned) {
      storageWarned = true;
      alert(
        "Browser storage is full, so your latest changes could not be saved.\n\n" +
        "Please click Backup to download your data, and use smaller images."
      );
    }

    return false;
  }
}

function saveSoon() {
  clearTimeout(saveTimer);

  if ($("saveState")) {
    $("saveState").textContent = "● SAVING...";
  }

  saveTimer = setTimeout(save, 250);
}

window.addEventListener("beforeunload", () => {
  if (saveTimer) save();
});


/* =====================================
   HELPER FUNCTIONS
===================================== */

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function imageMarkup(src, alt = "") {
  return src
    ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}">`
    : "🔥";
}

function flagBadge(countryCode) {
  const code = String(countryCode || "").toUpperCase();
  if (!code || !COUNTRY_EMOJI[code]) return "";

  const src = `https://flagcdn.com/w80/${code.toLowerCase()}.png`;

  return `<span class="ffws-flag"><img class="ffws-flag-img" src="${src}" crossorigin="anonymous" alt="${escapeHtml(code)}" onerror="this.replaceWith(document.createTextNode(this.alt))"></span>`;
}

function ordinal(number) {
  const n = Number(number);

  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;

  return `${n}${({ 1: "st", 2: "nd", 3: "rd" })[n % 10] || "th"}`;
}

function pointsFor(row) {
  const position = Number(row.position);

  const place =
    position >= 1 && position <= 12
      ? Number(state.placement[position - 1]) || 0
      : 0;

  const kills = Math.max(0, Number(row.kills) || 0);
  const kill = kills * Number(state.killValue || 0);

  return {
    place,
    kill,
    total: place + kill
  };
}

/* Rush matches use the Rush team list; normal matches use the normal team list */
function teamsForPool(pool) {
  return pool === state.rushMatches ? state.rush.teams : state.teams;
}

function rushStageLine() {
  const target = Math.max(1, Number(state.rushTargetPoints) || 80);
  return `${state.rush.stageName} • TARGET ${target} PTS`;
}

function getMatchRow(matchIndex, teamIndex, pool = state.matches) {
  return pool?.[matchIndex]?.[teamIndex] || {
    position: "",
    kills: 0
  };
}

function getDuplicatePositions(matchIndex, pool = state.matches) {
  const counts = {};
  const duplicates = new Set();

  (pool[matchIndex] || []).forEach(row => {
    const pos = Number(row.position);
    if (pos >= 1 && pos <= 12) {
      counts[pos] = (counts[pos] || 0) + 1;
      if (counts[pos] > 1) {
        duplicates.add(pos);
      }
    }
  });

  return duplicates;
}

function matchHasData(match) {
  return match.some(row =>
    row.position !== "" || Number(row.kills) > 0
  );
}


/* =====================================
   NORMAL & CHAMPION RUSH CALCULATIONS
===================================== */

function matchStandings(index, pool = state.matches) {
  return teamsForPool(pool)
    .map((team, i) => {
      const row = getMatchRow(index, i, pool);
      const points = pointsFor(row);

      return {
        team,
        index: i,
        position: row.position,
        kills: Number(row.kills) || 0,
        ...points
      };
    })
    .sort((a, b) =>
      b.total - a.total ||
      b.kills - a.kills ||
      (Number(a.position) || 99) - (Number(b.position) || 99) ||
      a.index - b.index
    );
}

function overallStandings(pool = state.matches) {
  return teamsForPool(pool)
    .map((team, i) => {
      let placementPoints = 0;
      let totalKills = 0;
      let totalKillPoints = 0;
      let matchesPlayed = 0;
      let booyah = 0;

      pool.forEach((_, matchIndex) => {
        const row = getMatchRow(matchIndex, i, pool);
        const points = pointsFor(row);

        placementPoints += points.place;
        totalKillPoints += points.kill;
        totalKills += Number(row.kills) || 0;

        if (row.position !== "" || Number(row.kills) > 0) {
          matchesPlayed++;
        }

        if (Number(row.position) === 1) {
          booyah++;
        }
      });

      return {
        team,
        index: i,
        placementPoints,
        totalKillPoints,
        kills: totalKills,
        matchesPlayed,
        booyah,
        total: placementPoints + totalKillPoints
      };
    })
    .sort((a, b) =>
      b.total - a.total ||
      b.booyah - a.booyah ||
      b.kills - a.kills ||
      b.placementPoints - a.placementPoints ||
      a.index - b.index
    );
}

/* Champion Rush Standings:
   - Iterates through matches 1 -> 10 sequentially
   - A team becomes rushEligible once its running total >= rushTargetPoints
   - Booyah before reaching target does NOT qualify for Rush Champion
   - First ELIGIBLE team to win BOOYAH! (1st position) after reaching target becomes Champion
*/
function rushOverallStandings() {
  const target = Math.max(1, Number(state.rushTargetPoints) || 80);

  const teamStats = state.rush.teams.map((team, i) => ({
    team,
    index: i,
    placementPoints: 0,
    totalKillPoints: 0,
    kills: 0,
    matchesPlayed: 0,
    booyah: 0,
    total: 0,
    rushEligible: false,
    rushBooyahMatch: null,
    rushBooyahOrder: Infinity
  }));

  let nextBooyahRank = 1;

  for (let matchIndex = 0; matchIndex < state.rushMatches.length; matchIndex++) {
    for (let i = 0; i < teamStats.length; i++) {
      const stat = teamStats[i];
      const row = getMatchRow(matchIndex, i, state.rushMatches);
      const points = pointsFor(row);

      if (row.position !== "" || Number(row.kills) > 0) {
        stat.matchesPlayed++;
      }

      const isBooyah = Number(row.position) === 1;
      if (isBooyah) {
        stat.booyah++;
      }

      stat.total += points.total;
      stat.placementPoints += points.place;
      stat.totalKillPoints += points.kill;
      stat.kills += Number(row.kills) || 0;

      if (stat.total >= target) {
        stat.rushEligible = true;
      }

      if (stat.rushEligible && isBooyah && stat.rushBooyahMatch === null) {
        stat.rushBooyahMatch = matchIndex;
        stat.rushBooyahOrder = nextBooyahRank++;
      }
    }
  }

  return teamStats.sort((a, b) =>
    a.rushBooyahOrder - b.rushBooyahOrder ||
    Number(b.rushEligible) - Number(a.rushEligible) ||
    b.total - a.total ||
    b.booyah - a.booyah ||
    b.kills - a.kills ||
    b.placementPoints - a.placementPoints ||
    a.index - b.index
  );
}


/* =====================================
   ENTRANCE ANIMATION HELPER
===================================== */

let enterTimer = null;

function playEnter(view) {
  if (!view) return;

  document.querySelectorAll(".view.enter").forEach(v => v.classList.remove("enter"));

  void view.offsetWidth;

  view.classList.add("enter");

  clearTimeout(enterTimer);
  enterTimer = setTimeout(() => view.classList.remove("enter"), 1500);
}


/* =====================================
   HOME SIDEBAR TAB SWITCHING
===================================== */

function setHomeTab(tab) {
  const validTabs = ["normal", "championRush", "about"];
  activeHomeTab = validTabs.includes(tab) ? tab : "normal";

  document.querySelectorAll("[data-home-tab]").forEach(btn => {
    const isActive = btn.dataset.homeTab === activeHomeTab;
    btn.classList.toggle("active", isActive);
    if (isActive) {
      btn.setAttribute("aria-current", "page");
    } else {
      btn.removeAttribute("aria-current");
    }
  });

  document.querySelectorAll(".home-tab-content").forEach(content => {
    content.classList.remove("active");
  });

  if (activeHomeTab === "normal") {
    $("tabNormal")?.classList.add("active");
  } else if (activeHomeTab === "championRush") {
    $("tabChampionRush")?.classList.add("active");
  } else if (activeHomeTab === "about") {
    $("tabAbout")?.classList.add("active");
  }
}


/* =====================================
   PAGE NAVIGATION (HOME + NORMAL + RUSH)
===================================== */

const RUSH_VIEWS = ["rushSetup", "rushBranding", "rushParticipants", "rushMatch", "rushOverall", "rushPodium", "rushChampion"];

function setView(view, match) {
  const targetView = view || "home";
  const onLogin = targetView === "login";
  const onPicker = targetView === "tournaments" || targetView === "admin" || onLogin;

  document.body.classList.toggle("on-picker", onPicker);
  document.body.classList.toggle("on-login", onLogin);

  document.querySelectorAll(".view").forEach(element => {
    element.classList.remove("active");
  });

  const target = $(targetView + "View");
  if (target) {
    target.classList.add("active");
  }

  const isRushMode = RUSH_VIEWS.includes(targetView);
  const isNormalTourMode = !isRushMode && targetView !== "home" && !onPicker;

  activeMode = isRushMode ? "rush" : "normal";
  renderBrandMark();

  if ($("tourNavWrap")) {
    $("tourNavWrap").style.display = isNormalTourMode ? "block" : "none";
  }

  if ($("rushNavWrap")) {
    $("rushNavWrap").style.display = isRushMode ? "block" : "none";
  }

  document.querySelectorAll(".nav-btn[data-view]").forEach(button => {
    const isActive =
      button.dataset.view === targetView &&
      (
        targetView !== "match" ||
        Number(button.dataset.match) === Number(match)
      );

    button.classList.toggle("active", isActive);
    if (isActive) {
      button.setAttribute("aria-current", "page");
    } else {
      button.removeAttribute("aria-current");
    }
  });

  document.querySelectorAll(".nav-btn[data-rush-view]").forEach(button => {
    const isActive =
      button.dataset.rushView === targetView &&
      (
        targetView !== "rushMatch" ||
        Number(button.dataset.rushMatch) === Number(match)
      );

    button.classList.toggle("active", isActive);
    if (isActive) {
      button.setAttribute("aria-current", "page");
    } else {
      button.removeAttribute("aria-current");
    }
  });

  if (targetView === "home") {
    setHomeTab(activeHomeTab);
  }

  if (targetView === "rushSetup") renderRushSetup();
  if (targetView === "participants") renderParticipants("normal");
  if (targetView === "rushParticipants") renderParticipants("rush");
  if (targetView === "rushBranding") { renderRushBranding(); renderRushTeams(); }
  if (targetView === "rushMatch") {
    currentRushMatch = Math.max(0, Math.min(9, Number(match) || 0));
    renderRushMatch();
  }
  if (targetView === "rushOverall") renderRushOverall();
  if (targetView === "rushPodium") renderRushPodium();
  if (targetView === "rushChampion") renderRushChampion();

  if (targetView === "match") {
    currentMatch = Math.max(0, Math.min(7, Number(match) || 0));
    renderMatch();
  }

  if (targetView === "overall") renderOverall();
  if (targetView === "podium") renderPodium();

  playEnter(target);

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}


/* =====================================
   BRANDING & BACKGROUNDS
===================================== */

function cssUrl(src) {
  return `url("${String(src).replace(/"/g, "%22").replace(/\n/g, "")}")`;
}

function applyPosterBackground() {
  const apply = (podiumEl, matchEl, src) => {
    if (src) {
      const bgUrl = cssUrl(src);

      if (podiumEl) {
        podiumEl.style.backgroundImage = `linear-gradient(#080b13bb, #080b13dd), ${bgUrl}`;
        podiumEl.style.backgroundSize = "cover";
        podiumEl.style.backgroundPosition = "center";
      }

      if (matchEl) {
        matchEl.style.backgroundImage =
          `linear-gradient(135deg, rgba(35, 17, 70, 0.85), rgba(29, 12, 58, 0.92)), ${bgUrl}`;
        matchEl.style.backgroundSize = "cover";
        matchEl.style.backgroundPosition = "center";
      }
    } else {
      if (podiumEl) podiumEl.style.backgroundImage = "";
      if (matchEl) matchEl.style.backgroundImage = "";
    }
  };

  // Normal tour posters use normal background, Rush posters use Rush background
  apply($("podiumPoster"), $("matchPoster"), state.posterBackground);
  apply($("rushPodiumPoster"), $("rushMatchPoster"), state.rush.posterBackground);
}

function renderBranding() {
  if ($("tournamentName")) {
    $("tournamentName").value = state.tournamentName;
  }

  if ($("stageName")) {
    $("stageName").value = state.stageName;
  }

  if ($("organizationName")) {
    $("organizationName").value = state.organizationName;
  }

  if ($("killValue")) {
    $("killValue").value = state.killValue;
  }

  if ($("rushTargetPoints")) {
    $("rushTargetPoints").value = state.rushTargetPoints;
  }

  if ($("rushSetupTargetInput")) {
    $("rushSetupTargetInput").value = state.rushTargetPoints;
  }

  renderBrandMark();

  if ($("tournamentLogoPreview")) {
    $("tournamentLogoPreview").innerHTML =
      state.tournamentLogo
        ? imageMarkup(state.tournamentLogo)
        : "🔥";
  }

  if ($("orgLogoPreview")) {
    $("orgLogoPreview").innerHTML =
      state.orgLogo
        ? imageMarkup(state.orgLogo)
        : "ORG";
  }

  renderRushBranding();
  applyPosterBackground();
}

function renderBrandMark() {
  if (!$("brandMark")) return;

  const onPicker = document.body.classList.contains("on-picker");
  const logo = activeMode === "rush" ? state.rush.tournamentLogo : state.tournamentLogo;
  $("brandMark").innerHTML = !onPicker && logo ? imageMarkup(logo) : "🔥";
}

function renderRushBranding() {
  const r = state.rush;

  if ($("rushTournamentName")) $("rushTournamentName").value = r.tournamentName;
  if ($("rushStageName")) $("rushStageName").value = r.stageName;
  if ($("rushOrganizationName")) $("rushOrganizationName").value = r.organizationName;

  if ($("rushTournamentLogoPreview")) {
    $("rushTournamentLogoPreview").innerHTML =
      r.tournamentLogo ? imageMarkup(r.tournamentLogo) : "🔥";
  }

  if ($("rushOrgLogoPreview")) {
    $("rushOrgLogoPreview").innerHTML =
      r.orgLogo ? imageMarkup(r.orgLogo) : "ORG";
  }

  renderBrandMark();
}


/* =====================================
   PLACEMENT POINTS
===================================== */

function renderPlacement() {
  if (!$("placementGrid")) return;

  $("placementGrid").innerHTML =
    state.placement.map((value, i) => `
      <div class="place-box">
        <label>${ordinal(i + 1)} Place</label>

        <input
          type="number"
          min="0"
          step="0.5"
          value="${value}"
          data-placement="${i}"
        >
      </div>
    `).join("");
}


/* =====================================
   TEAM SETUP: NAME, FLAG, LOGO & PHOTO
===================================== */

function renderTeamGrid(gridId, teams, idPrefix) {
  if (!$(gridId)) return;

  $(gridId).innerHTML =
    teams.map((team, i) => {
      const countryOptions = COUNTRIES.map(c =>
        `<option value="${c.code}" ${team.country === c.code ? "selected" : ""}>${c.label}</option>`
      ).join("");

      return `
        <div class="team-edit">

          <span class="team-num">
            #${String(i + 1).padStart(2, "0")}
          </span>

          <div class="team-edit-media">
            <div class="team-logo-thumb" title="Team Logo">
              ${
                team.logo
                  ? `<img src="${escapeHtml(team.logo)}" alt="${escapeHtml(team.name)} logo">`
                  : "⚡"
              }
            </div>

            <div class="team-photo-thumb" title="Team / Roster Photo (Booyah)">
              ${
                team.photo
                  ? `<img src="${escapeHtml(team.photo)}" alt="${escapeHtml(team.name)} photo">`
                  : "📷"
              }
            </div>
          </div>

          <input
            type="text"
            value="${escapeHtml(team.name)}"
            data-team-name="${i}"
            aria-label="Team ${i + 1} name"
          >

          <select
            class="team-edit-country"
            data-team-country="${i}"
            aria-label="Team ${i + 1} country"
          >
            ${countryOptions}
          </select>

          <div class="team-upload-group">
            <label class="team-upload" for="${idPrefix}Logo${i}">
              + LOGO
              <input
                id="${idPrefix}Logo${i}"
                type="file"
                accept="image/*"
                data-team-logo="${i}"
              >
            </label>

            <label class="team-upload photo-btn" for="${idPrefix}Photo${i}">
              + PIC
              <input
                id="${idPrefix}Photo${i}"
                type="file"
                accept="image/*"
                data-team-photo="${i}"
              >
            </label>
          </div>

        </div>
      `;
    }).join("");
}

function renderTeams() {
  renderTeamGrid("teamEditorGrid", state.teams, "team");
}

function renderRushTeams() {
  renderTeamGrid("rushTeamEditorGrid", state.rush.teams, "rushTeam");
}


/* =====================================
   MATCH SCORE INPUT (SHARED FOR 8 & 10 MATCHES)
===================================== */

function buildScoreRowsHtml(matchIndex, pool, posAttr, killAttr) {
  const rows = pool[matchIndex];
  const duplicates = getDuplicatePositions(matchIndex, pool);

  const warning = duplicates.size
    ? `
      <div style="
        background:#32151e;
        border:1px solid #702637;
        color:#ff8794;
        border-radius:9px;
        padding:9px 11px;
        margin:6px 0 8px;
        font-size:11px;
        font-weight:700;
      ">
        ⚠ Duplicate position: ${[...duplicates].map(ordinal).join(", ")}.
        Each position should be used by only one team.
      </div>
    `
    : "";

  return warning +
    teamsForPool(pool).map((team, i) => {
      const row = rows[i] || {
        position: "",
        kills: 0
      };

      const isDup = duplicates.has(Number(row.position));

      return `
        <div class="score-row" style="${isDup ? "border-color:#ef5366;" : ""}">

          <div class="score-team">

            ${
              team.logo
                ? `<img src="${escapeHtml(team.logo)}" alt="">`
                : `<span>⚡</span>`
            }

            <span>${escapeHtml(team.name)}</span>

          </div>

          <select ${posAttr}="${i}" title="${isDup ? "Duplicate position in this match" : ""}">
            <option value="">—</option>

            ${
              Array.from({ length: 12 }, (_, n) => `
                <option
                  value="${n + 1}"
                  ${Number(row.position) === n + 1 ? "selected" : ""}
                >
                  ${ordinal(n + 1)}
                </option>
              `).join("")
            }

          </select>

          <input
            type="number"
            min="0"
            step="1"
            value="${Number(row.kills) || 0}"
            ${killAttr}="${i}"
            aria-label="${escapeHtml(team.name)} kills"
          >

        </div>
      `;
    }).join("");
}

function renderScoreRows() {
  if (!$("scoreRows")) return;
  $("scoreRows").innerHTML = buildScoreRowsHtml(
    currentMatch,
    state.matches,
    "data-position",
    "data-kills"
  );
}

function renderRushScoreRows() {
  if (!$("rushScoreRows")) return;
  $("rushScoreRows").innerHTML = buildScoreRowsHtml(
    currentRushMatch,
    state.rushMatches,
    "data-rush-position",
    "data-rush-kills"
  );
}


/* =====================================
   BOOYAH CARD & FFWS TABLE (SHARED)
===================================== */

function booyahCardHtml(row) {
  const team = row ? row.team : null;

  const photo = team && team.photo
    ? `<img class="ffws-booyah-roster-bg" src="${escapeHtml(team.photo)}" alt="${escapeHtml(team.name)} team pic">`
    : `
      <div class="ffws-booyah-placeholder">
        <span style="font-size:26px;">📷</span>
        <span>TEAM PHOTO</span>
      </div>
    `;

  const flag = team ? flagBadge(team.country) : "";

  const logo = team && team.logo
    ? `<img class="ffws-1st-logo" src="${escapeHtml(team.logo)}" alt="${escapeHtml(team.name)} logo">`
    : "";

  const name = team ? escapeHtml(team.name) : "TEAM NAME";
  const nameLen = team ? String(team.name || "").length : 9;
  const nameSize = nameLen > 28 ? 10 : nameLen > 20 ? 11.5 : nameLen > 13 ? 13 : 15;

  const elims = row ? row.kill : 0;
  const place = row ? row.place : 0;
  const total = row ? row.total : 0;

  return `
    <div class="ffws-booyah-box">

      <svg class="ffws-card-frame" viewBox="0 0 100 100" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="ffwsFrameGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#8650ea"/>
            <stop offset="1" stop-color="#4a1fa3"/>
          </linearGradient>
        </defs>
        <polygon points="0,4 6,0 100,0 100,87 91,100 5,100 0,94" fill="url(#ffwsFrameGrad)"/>
        <polygon points="0,4 6,0 26,0 0,13" fill="#f7c531"/>
        <polyline points="70,1.5 98.5,1.5 98.5,17" fill="none" stroke="#f7c531" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
        <polygon points="0,78 0,94 5,100 24,100" fill="#f7c531"/>
      </svg>

      <div class="ffws-booyah-badge">BOOYAH!</div>

      <div class="ffws-booyah-center">
        ${photo}

        <svg class="ffws-photo-mask" viewBox="0 0 100 100" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="0,0 38,0 0,17" fill="#6a35cf"/>
          <polygon points="100,0 84,0 100,8" fill="#6a35cf"/>
          <polyline points="38,0 0,17" fill="none" stroke="#f7c531" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
        </svg>
      </div>

      <div class="ffws-1st-banner">
        <span class="ffws-1st-box">1ST</span>
        <span class="ffws-1st-team-bar">
          ${flag}
          ${logo}
          <span class="ffws-booyah-team" style="font-size:${nameSize}px;">${name}</span>
        </span>
      </div>

      <div class="ffws-booyah-stats">
        <div class="ffws-stat-cell elims">
          <small>ELIMS<em>PTS</em></small>
          <strong>${elims}</strong>
        </div>
        <div class="ffws-stat-cell place">
          <small>PLACEMENT<em>PTS</em></small>
          <strong>${place}</strong>
        </div>
        <div class="ffws-stat-cell total">
          <small>TOTAL<em>PTS</em></small>
          <strong>${total}</strong>
        </div>
      </div>

    </div>
  `;
}

function buildFfwsBoardHtml(matchIndex, pool) {
  const rows = matchStandings(matchIndex, pool);

  const booyahRow = rows.find(r => Number(r.position) === 1) || null;
  const rest = booyahRow ? rows.filter(r => r !== booyahRow) : rows;
  const firstRank = booyahRow ? 2 : 1;

  const firstHtml = booyahCardHtml(booyahRow);

  const restHtml = rest
    .map((row, idx) => {
      const rankNum = idx + firstRank;
      return `
        <div class="ffws-row">
          <div class="ffws-team-strip">
            <span class="ffws-rank">${ordinal(rankNum).toUpperCase()}</span>
            ${flagBadge(row.team.country)}
            ${
              row.team.logo
                ? `<img src="${escapeHtml(row.team.logo)}" alt="">`
                : `<span>⚡</span>`
            }
            <span class="ffws-team-name">${escapeHtml(row.team.name)}</span>
          </div>
          <div class="ffws-val elims">${row.kill}</div>
          <div class="ffws-val place">${row.place}</div>
          <div class="ffws-val total">${row.total}</div>
        </div>
      `;
    })
    .join("");

  return `
    <div class="ffws-board">
      ${firstHtml}
      <div class="ffws-right-col">
        <div class="ffws-col-head">
          <span></span>
          <span class="ffws-head-elims">ELIMS PTS</span>
          <span class="ffws-head-place">PLACEMENT PTS</span>
          <span class="ffws-head-total">TOTAL PTS</span>
        </div>
        ${restHtml}
      </div>
    </div>
  `;
}


/* =====================================
   NORMAL MATCH & OVERALL & PODIUM RENDER
===================================== */

function renderMatch() {
  const n = currentMatch + 1;

  if ($("matchHeading")) {
    $("matchHeading").innerHTML = `Match ${n} <span>Score Input</span>`;
  }

  if ($("scoreInputTitle")) {
    $("scoreInputTitle").textContent = `MATCH ${n} SCORE INPUT`;
  }

  if ($("matchStamp")) {
    $("matchStamp").textContent = `MATCH ${n}`;
  }

  if ($("matchPosterName")) {
    $("matchPosterName").textContent = state.tournamentName;
  }

  if ($("matchPosterTop")) {
    $("matchPosterTop").textContent = state.tournamentName;
  }

  if ($("matchPosterStage")) {
    $("matchPosterStage").textContent = state.stageName;
  }

  if ($("matchPosterOrg")) {
    $("matchPosterOrg").textContent = state.organizationName;
  }

  if ($("matchPosterLogo")) {
    $("matchPosterLogo").innerHTML =
      state.tournamentLogo
        ? imageMarkup(state.tournamentLogo)
        : "🔥";
  }

  applyPosterBackground();
  renderScoreRows();

  if ($("matchTable")) {
    $("matchTable").innerHTML = buildFfwsBoardHtml(currentMatch, state.matches);
  }
}

function totalRowHtml(row, rank, isRush = false) {
  const team = row.team;

  const logo = team.logo
    ? `<img src="${escapeHtml(team.logo)}" alt="">`
    : `<span class="t-logo-fallback">⚡</span>`;

  const rushTag = isRush && row.rushEligible
    ? `<span class="rush-badge">${
        row.rushBooyahMatch !== null
          ? `RUSH WIN M${row.rushBooyahMatch + 1}`
          : "ELIGIBLE"
      }</span>`
    : "";

  return `
    <div class="total-row ${rank === 1 ? "top" : ""}">
      <span class="t-rank">${rank}</span>

      <span class="t-team">
        ${flagBadge(team.country)}
        ${logo}
        <span class="t-name">${escapeHtml(team.name)}${rushTag}</span>
      </span>

      <span>${row.matchesPlayed}</span>
      <span>${row.totalKillPoints}</span>
      <span>${row.placementPoints}</span>
      <span>${row.booyah}</span>
      <span class="t-total">${row.total}</span>
    </div>
  `;
}

function totalTableHtml(rows, startRank, isRush = false) {
  return `
    <div class="total-table">
      <div class="total-head">
        <span>RANK</span>
        <span>TEAMS</span>
        <span>GAME</span>
        <span>ELIMS</span>
        <span>PLACEMENT PTS</span>
        <span>BOOYAH</span>
        <span>TOTAL</span>
      </div>

      ${rows.map((row, i) => totalRowHtml(row, startRank + i, isRush)).join("")}
    </div>
  `;
}

function championBannerHtml(row, subtitle = "TOURNAMENT CHAMPION") {
  const team = row ? row.team : null;

  const photo = team && team.photo
    ? `<img class="total-champ-img" src="${escapeHtml(team.photo)}" alt="${escapeHtml(team.name)} team photo">`
    : `<div class="total-champ-placeholder"><span>🏆</span><small>TEAM PHOTO</small></div>`;

  const logo = team && team.logo
    ? `<img class="total-champ-logo" src="${escapeHtml(team.logo)}" alt="">`
    : "";

  const flag = team ? flagBadge(team.country) : "";
  const name = team ? escapeHtml(team.name) : "TEAM NAME";

  return `
    <div class="total-champ">

      <div class="total-champ-photo">
        ${photo}
        <span class="total-champ-tag">CHAMPIONS</span>
      </div>

      <div class="total-champ-info">

        <div class="total-champ-stats">
          <div><small><span>ELIMS</span></small><strong>${row ? row.totalKillPoints : 0}</strong></div>
          <div><small><span>BOOYAH!</span></small><strong>${row ? row.booyah : 0}</strong></div>
          <div><small><span>TOTAL</span></small><strong>${row ? row.total : 0}</strong></div>
        </div>

        <div class="total-champ-team">
          ${flag}
          <i class="total-divider"></i>
          ${logo}
          <span>${name}</span>
        </div>

        <small class="total-champ-sub">${escapeHtml(subtitle)}</small>

      </div>
    </div>
  `;
}

function renderOverall() {
  if (!$("overallTable")) return;

  const rows = overallStandings(state.matches);
  const hasData = state.matches.some(matchHasData);

  if ($("overallTournamentLabel")) $("overallTournamentLabel").textContent = state.tournamentName;
  if ($("totalTournament")) $("totalTournament").textContent = state.tournamentName;
  if ($("totalSub")) $("totalSub").textContent = state.stageName;
  if ($("totalOrg")) $("totalOrg").textContent = state.organizationName;
  if ($("totalLogo")) {
    $("totalLogo").innerHTML = state.tournamentLogo ? imageMarkup(state.tournamentLogo) : "🔥";
  }

  $("overallTable").innerHTML = `
    ${championBannerHtml(hasData ? rows[0] : null)}

    <div class="total-tables">
      ${totalTableHtml(rows.slice(0, 6), 1, false)}
      ${totalTableHtml(rows.slice(6, 12), 7, false)}
    </div>
  `;

  renderMatchSummary();
}

function buildSummaryGridHtml(matchesPool, extraGridClass = "") {
  return `
    <div class="match-summary-grid ${extraGridClass}">
      ${
        matchesPool.map((match, matchIndex) => {
          const rows = matchStandings(matchIndex, matchesPool);

          const totalKills = match.reduce(
            (sum, row) => sum + (Number(row.kills) || 0),
            0
          );

          const played = matchHasData(match);

          const winner = played
            ? (rows.find(r => Number(r.position) === 1) || rows[0])
            : null;

          const topKiller = [...rows].sort((a, b) =>
            b.kills - a.kills ||
            b.total - a.total
          )[0];

          return `
            <div class="summary-card">
              <h3>MATCH ${matchIndex + 1}</h3>
              ${
                !played
                  ? `<p>Result not entered yet</p>`
                  : `
                    <p>
                      Winner:
                      <strong class="summary-winner">
                        ${escapeHtml(winner.team.name)}
                      </strong>
                    </p>
                    <p>
                      Winner Points:
                      <strong>${winner.total}</strong>
                    </p>
                    <p>
                      Total Kills:
                      <strong>${totalKills}</strong>
                    </p>
                    <p>
                      Top Killer:
                      <strong>${escapeHtml(topKiller.team.name)}</strong>
                      (${topKiller.kills} kills)
                    </p>
                  `
              }
            </div>
          `;
        }).join("")
      }
    </div>
  `;
}

function renderMatchSummary() {
  if (!$("matchSummary")) return;
  $("matchSummary").innerHTML = buildSummaryGridHtml(state.matches, "");
}

function buildPodiumCardsHtml(topThreeRows) {
  const ordered = [topThreeRows[1], topThreeRows[0], topThreeRows[2]];
  const ranks = [2, 1, 3];

  return ordered.map((row, i) => {
    if (!row) return "";

    const rank = ranks[i];

    return `
      <article class="winner-card ${rank === 1 ? "first" : ""}">

        ${
          rank === 1
            ? '<div class="winner-crown">👑</div>'
            : ""
        }

        <div class="winner-rank">
          RANK ${rank}
        </div>

        <div class="winner-logo">
          ${
            row.team.logo
              ? imageMarkup(row.team.logo, row.team.name)
              : "⚡"
          }
        </div>

        <h3>${escapeHtml(row.team.name)} ${flagBadge(row.team.country)}</h3>

        <p>${row.total} PTS • 🏆 ${row.booyah} BOOYAH</p>

        <div class="winner-tag">
          ${
            rank === 1
              ? "CHAMPION"
              : rank === 2
                ? "RUNNER UP"
                : "SECOND RUNNER UP"
          }
        </div>

      </article>
    `;
  }).join("");
}

function renderPodium() {
  if (!$("podiumCards")) return;

  const hasData = state.matches.some(matchHasData);
  const rows = hasData ? overallStandings(state.matches).slice(0, 3) : [];

  if ($("podiumTournament")) $("podiumTournament").textContent = state.tournamentName;
  if ($("podiumOrg")) $("podiumOrg").textContent = state.organizationName + " PRESENTS";
  if ($("podiumStage")) $("podiumStage").textContent = state.stageName;
  if ($("podiumLogo")) {
    $("podiumLogo").innerHTML = state.tournamentLogo ? imageMarkup(state.tournamentLogo) : "🔥";
  }

  if (!hasData) {
    $("podiumCards").innerHTML =
      '<p class="muted" style="text-align:center;padding:30px 10px;">' +
      'Enter match scores first to generate the Top 3 winners.</p>';
    applyPosterBackground();
    return;
  }

  $("podiumCards").innerHTML = buildPodiumCardsHtml(rows);
  applyPosterBackground();
}


/* =====================================
   CHAMPION RUSH RENDERERS (10 MATCHES + OVERALL + PODIUM + SOLO CHAMPION)
===================================== */

function renderRushSetup() {
  if ($("rushSetupTargetInput")) {
    $("rushSetupTargetInput").value = state.rushTargetPoints;
  }

  if ($("rushRulesSummary")) {
    $("rushRulesSummary").textContent =
      `Format: Up to 10 Matches • Kill Value: ${state.killValue} PTS • Rush Target: ${state.rushTargetPoints} PTS • ` +
      `First ELIGIBLE team to win BOOYAH! after target wins Champion • Placement: ${state.placement.slice(0, 6).join(" / ")}...`;
  }
}

function renderRushMatch() {
  const n = currentRushMatch + 1;

  if ($("rushMatchHeading")) {
    $("rushMatchHeading").innerHTML = `Rush Match ${n} <span>Score Input</span>`;
  }

  if ($("rushScoreInputTitle")) {
    $("rushScoreInputTitle").textContent = `RUSH MATCH ${n} SCORE INPUT`;
  }

  if ($("rushMatchStamp")) {
    $("rushMatchStamp").textContent = `MATCH ${n}`;
  }

  if ($("rushMatchPosterName")) {
    $("rushMatchPosterName").textContent = state.rush.tournamentName;
  }

  if ($("rushMatchPosterTop")) {
    $("rushMatchPosterTop").textContent = state.rush.tournamentName;
  }

  if ($("rushMatchPosterStage")) {
    $("rushMatchPosterStage").textContent = rushStageLine();
  }

  if ($("rushMatchPosterOrg")) {
    $("rushMatchPosterOrg").textContent = state.rush.organizationName;
  }

  if ($("rushMatchPosterLogo")) {
    $("rushMatchPosterLogo").innerHTML =
      state.rush.tournamentLogo
        ? imageMarkup(state.rush.tournamentLogo)
        : "🔥";
  }

  applyPosterBackground();
  renderRushScoreRows();

  if ($("rushMatchTable")) {
    $("rushMatchTable").innerHTML = buildFfwsBoardHtml(currentRushMatch, state.rushMatches);
  }
}

function renderRushOverall() {
  if (!$("rushOverallTable")) return;

  const rows = rushOverallStandings();
  const hasData = state.rushMatches.some(matchHasData);
  const target = Math.max(1, Number(state.rushTargetPoints) || 80);

  if ($("rushOverallTournamentLabel")) $("rushOverallTournamentLabel").textContent = state.rush.tournamentName;
  if ($("rushTotalTournament")) $("rushTotalTournament").textContent = state.rush.tournamentName;
  if ($("rushTotalSub")) {
    $("rushTotalSub").textContent = rushStageLine();
  }
  if ($("rushTotalOrg")) $("rushTotalOrg").textContent = state.rush.organizationName;
  if ($("rushTotalLogo")) {
    $("rushTotalLogo").innerHTML = state.rush.tournamentLogo ? imageMarkup(state.rush.tournamentLogo) : "🔥";
  }

  const championSub = hasData && rows[0]
    ? (rows[0].rushBooyahMatch !== null
        ? `CHAMPION RUSH WINNER (BOOYAH IN MATCH ${rows[0].rushBooyahMatch + 1})`
        : rows[0].rushEligible
          ? `ELIGIBLE • WAITING FOR BOOYAH (${target}+ PTS)`
          : `CURRENT LEADER • TARGET ${target} PTS`)
    : `CHAMPION RUSH TARGET: ${target} PTS`;

  $("rushOverallTable").innerHTML = `
    ${championBannerHtml(hasData ? rows[0] : null, championSub)}

    <div class="total-tables">
      ${totalTableHtml(rows.slice(0, 6), 1, true)}
      ${totalTableHtml(rows.slice(6, 12), 7, true)}
    </div>
  `;

  if ($("rushMatchSummary")) {
    $("rushMatchSummary").innerHTML = buildSummaryGridHtml(state.rushMatches, "rush-summary-grid");
  }
}

function renderRushPodium() {
  if (!$("rushPodiumCards")) return;

  const hasData = state.rushMatches.some(matchHasData);
  const rows = hasData ? rushOverallStandings().slice(0, 3) : [];

  if ($("rushPodiumTournament")) $("rushPodiumTournament").textContent = state.rush.tournamentName;
  if ($("rushPodiumOrg")) $("rushPodiumOrg").textContent = state.rush.organizationName + " PRESENTS";
  if ($("rushPodiumStage")) {
    $("rushPodiumStage").textContent = rushStageLine();
  }
  if ($("rushPodiumLogo")) {
    $("rushPodiumLogo").innerHTML = state.rush.tournamentLogo ? imageMarkup(state.rush.tournamentLogo) : "🔥";
  }

  if (!hasData) {
    $("rushPodiumCards").innerHTML =
      '<p class="muted" style="text-align:center;padding:30px 10px;">' +
      'Enter Rush match scores first to generate the Top 3 winners.</p>';
    applyPosterBackground();
    return;
  }

  $("rushPodiumCards").innerHTML = buildPodiumCardsHtml(rows);
  applyPosterBackground();
}

function fitChampionPoster() {
  fitScaledPoster("scpFit", "scpScale");
}

function fitScaledPoster(outerId, innerId) {
  const outer = $(outerId);
  const inner = $(innerId);
  if (!outer || !inner) return;

  const available = outer.clientWidth;
  if (!available) return;

  const k = Math.min(1, available / 540);

  inner.style.transform = k < 1 ? `scale(${k})` : "";
  outer.style.height = k < 1 ? `${inner.offsetHeight * k}px` : "";
}

window.addEventListener("resize", () => {
  fitChampionPoster();
  fitScaledPoster("ptFit", "ptScale");
  fitScaledPoster("rushPtFit", "rushPtScale");
});

/* =====================================
   PARTICIPANT TEAMS POSTER
   (Normal Tour and Champion Rush, each with its own teams)
===================================== */

function participantsCtx(mode) {
  const rush = mode === "rush";
  const src = rush ? state.rush : state;

  return {
    rush,
    brand: src,
    teams: src.teams,
    cfg: src.teamsPoster,
    posterId: rush ? "rushParticipantsPoster" : "participantsPoster",
    prefix: rush ? "rushPt" : "pt"
  };
}

function renderParticipantInputs(mode) {
  const { cfg, prefix } = participantsCtx(mode);

  if ($(`${prefix}Title`)) $(`${prefix}Title`).value = cfg.title;
  if ($(`${prefix}Line1`)) $(`${prefix}Line1`).value = cfg.line1;
  if ($(`${prefix}Line2`)) $(`${prefix}Line2`).value = cfg.line2;
}

function renderParticipantsPoster(mode) {
  const { brand, teams, cfg, posterId, prefix } = participantsCtx(mode);
  const poster = $(posterId);
  if (!poster) return;

  // Title: split into two lines when it has 2+ words (like "GRAND / FINALS")
  const title = (cfg.title || "").trim() || "PARTICIPANT TEAMS";
  const words = title.split(/\s+/);
  const lines = words.length > 1
    ? [words[0], words.slice(1).join(" ")]
    : [title];
  const longest = Math.max(...lines.map(l => l.length));
  const titleCap = lines.length > 1 ? 56 : 72;
  const titleSize = Math.max(30, Math.min(titleCap, Math.floor(330 / (longest * 0.52))));

  const tile = team => {
    const name = String(team.name || "");
    const nameSize = name.length > 22 ? 8.5 : name.length > 15 ? 9.5 : 11;

    const logo = team.logo
      ? `<img src="${escapeHtml(team.logo)}" alt="">`
      : `<span class="pt-noLogo">⚡</span>`;

    return `
      <div class="pt-tile">
        <svg class="pt-tile-bg" viewBox="0 0 118 118" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="14,1 117,1 117,104 104,117 1,117 1,14"
                   fill="#111114" stroke="#5a5a64" stroke-width="1.2"/>
        </svg>
        <span class="pt-flag">${flagBadge(team.country)}</span>
        <div class="pt-logo">${logo}</div>
        <div class="pt-name" style="font-size:${nameSize}px;">${escapeHtml(name)}</div>
        <i class="pt-line"></i>
      </div>
    `;
  };

  const fallbackLine = `${teams.length} PARTICIPATING TEAMS`;

  poster.innerHTML = `
    <svg class="pt-deco" viewBox="0 0 540 675" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="${prefix}GlowA" cx="0.85" cy="0.08" r="0.5">
          <stop offset="0" stop-color="#d6a840" stop-opacity="0.5"/>
          <stop offset="1" stop-color="#d6a840" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="${prefix}GlowB" cx="0.1" cy="1" r="0.55">
          <stop offset="0" stop-color="#d6a840" stop-opacity="0.24"/>
          <stop offset="1" stop-color="#d6a840" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="540" height="675" fill="url(#${prefix}GlowA)"/>
      <rect width="540" height="675" fill="url(#${prefix}GlowB)"/>
      <polygon points="340,0 362,0 196,214 180,214" fill="#d6a840" opacity="0.10"/>
      <polygon points="414,0 422,0 268,214 262,214" fill="#d6a840" opacity="0.16"/>
      <polyline points="20,598 520,598" fill="none" stroke="#d6a840" stroke-opacity="0.55" stroke-width="1"/>
    </svg>

    <div class="pt-topline"><i></i><span>${escapeHtml(brand.tournamentName)}</span></div>

    <h2 class="pt-title" style="font-size:${titleSize}px;">
      ${lines.map(l => `<span>${escapeHtml(l)}</span>`).join("")}
    </h2>

    <div class="pt-stage" style="top:${58 + Math.round(titleSize * 0.95 * lines.length) + 14}px;">${escapeHtml(brand.stageName)}</div>

    <div class="pt-emblem">${brand.tournamentLogo ? imageMarkup(brand.tournamentLogo) : "🔥"}</div>

    <div class="pt-grid">${teams.map(tile).join("")}</div>

    <div class="pt-foot">
      <div class="pt-foot-left">
        <div class="pt-line1">${escapeHtml(cfg.line1.trim() || fallbackLine)}</div>
        ${cfg.line2.trim() ? `<div class="pt-line2">${escapeHtml(cfg.line2)}</div>` : ""}
      </div>
      <div class="pt-foot-right">
        ${brand.orgLogo ? `<span class="pt-orglogo">${imageMarkup(brand.orgLogo)}</span>` : ""}
        <span>${escapeHtml(brand.organizationName)}</span>
      </div>
    </div>
  `;

  if (brand.posterBackground) {
    poster.style.backgroundImage =
      `linear-gradient(rgba(5, 5, 8, 0.8), rgba(5, 5, 8, 0.92)), ${cssUrl(brand.posterBackground)}`;
    poster.style.backgroundSize = "cover";
    poster.style.backgroundPosition = "center";
  } else {
    poster.style.backgroundImage = "";
  }

  fitScaledPoster(`${prefix}Fit`, `${prefix}Scale`);
}

function renderParticipants(mode) {
  renderParticipantInputs(mode);
  renderParticipantsPoster(mode);
}

function bindParticipantsEvents() {
  [["pt", "normal"], ["rushPt", "rush"]].forEach(([prefix, mode]) => {
    [["Title", "title"], ["Line1", "line1"], ["Line2", "line2"]].forEach(([suffix, key]) => {
      $(`${prefix}${suffix}`)?.addEventListener("input", event => {
        participantsCtx(mode).cfg[key] = event.target.value;

        saveSoon();
        renderParticipantsPoster(mode);
      });
    });
  });

  $("printParticipantsBtn")?.addEventListener("click", () => {
    renderParticipants("normal");
    printView("participantsView");
  });

  $("downloadParticipantsPngBtn")?.addEventListener("click", () => {
    renderParticipants("normal");
    downloadPNG("participantsPoster", "Participant-Teams.png");
  });

  $("printRushParticipantsBtn")?.addEventListener("click", () => {
    renderParticipants("rush");
    printView("rushParticipantsView");
  });

  $("downloadRushParticipantsPngBtn")?.addEventListener("click", () => {
    renderParticipants("rush");
    downloadPNG("rushParticipantsPoster", "Champion-Rush-Participant-Teams.png");
  });
}

function renderRushChampion() {
  if (!$("soloChampionCard")) return;

  const r = state.rush;
  const hasData = state.rushMatches.some(matchHasData);
  const champion = hasData ? rushOverallStandings()[0] : null;
  const target = Math.max(1, Number(state.rushTargetPoints) || 80);

  if ($("soloChampLogo")) $("soloChampLogo").innerHTML = r.tournamentLogo ? imageMarkup(r.tournamentLogo) : "🔥";
  if ($("soloChampOrgLogo")) $("soloChampOrgLogo").innerHTML = r.orgLogo ? imageMarkup(r.orgLogo) : "";
  if ($("soloChampOrg")) $("soloChampOrg").textContent = r.organizationName;
  if ($("soloChampTournament")) $("soloChampTournament").textContent = r.tournamentName;
  if ($("soloChampStage")) $("soloChampStage").textContent = r.stageName;
  if ($("soloChampFoot")) $("soloChampFoot").textContent = "CHAMPION RUSH";
  if ($("soloChampFootR")) $("soloChampFootR").textContent = `TARGET ${target} PTS`;

  const statBox = (tab, value, unit, tag = "") => `
    <div class="scp-stat">
      <svg class="scp-stat-bg" viewBox="0 0 140 92" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="12,0 128,0 140,12 140,80 128,92 12,92 0,80 0,12"
                 fill="#1c0a52" fill-opacity="0.85" stroke="#8a5cf0" stroke-opacity="0.8" stroke-width="1.5"/>
      </svg>
      <div class="scp-stat-tab"><span>${tab}</span></div>
      <div class="scp-stat-body">
        <div class="scp-stat-value">${value}</div>
        <div class="scp-stat-unit">${unit}</div>
      </div>
      ${tag ? `<div class="scp-stat-tag">${escapeHtml(tag)}</div>` : ""}
    </div>
  `;

  // Photo is drawn as an SVG <image> clipped to an angled shape (cut top corners),
  // inside a gold angled frame. No background-colour masks needed.
  const photoBlock = (photoSrc, overlayHtml = "", overlayClass = "") => {
    const src = photoSrc ? escapeHtml(photoSrc) : "";

    const content = src
      ? `<image href="${src}" xlink:href="${src}" x="9" y="9" width="496" height="305" preserveAspectRatio="xMidYMin slice"/>`
      : `<rect x="9" y="9" width="496" height="305" fill="url(#scpPhGrad)"/>`;

    return `
      <div class="scp-photo-wrap">
        <svg class="scp-photo-svg" viewBox="0 0 508 317" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
          <defs>
            <linearGradient id="scpGoldGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#ffd23f"/>
              <stop offset="1" stop-color="#ff9a1f"/>
            </linearGradient>
            <radialGradient id="scpPhGrad" cx="0.5" cy="0.4" r="0.7">
              <stop offset="0" stop-color="#3a1b86"/>
              <stop offset="1" stop-color="#160a3a"/>
            </radialGradient>
            <clipPath id="scpPhotoClip">
              <polygon points="67,9 452,9 505,62 505,314 9,314 9,67"/>
            </clipPath>
          </defs>

          <polygon points="58,0 456,0 508,52 508,317 0,317 0,58" fill="url(#scpGoldGrad)"/>
          <g clip-path="url(#scpPhotoClip)">${content}</g>
        </svg>
        ${overlayHtml ? `<div class="scp-photo-over ${overlayClass}">${overlayHtml}</div>` : ""}
      </div>
    `;
  };

  const nameRow = (name, flag, logoHtml) => {
    const nameSize = name.length > 26 ? 14 : name.length > 20 ? 17 : name.length > 14 ? 20 : 25;

    return `
      <div class="scp-name-row">
        <div class="scp-name-bar">
          <div class="scp-name-text">
            ${flag}
            <span style="font-size:${nameSize}px;">${escapeHtml(name)}</span>
          </div>
        </div>

        <div class="scp-name-logo">
          <svg viewBox="0 0 92 68" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="scpHexGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#9b5cff"/>
                <stop offset="1" stop-color="#4c1fb0"/>
              </linearGradient>
            </defs>
            <polygon points="16,1 91,1 74,67 1,67" fill="url(#scpHexGrad)" stroke="#ffffff" stroke-width="2.5"/>
          </svg>
          <div class="scp-name-logo-img">${logoHtml}</div>
        </div>
      </div>
    `;
  };

  if (!champion) {
    // No scores yet: preview the first Rush team that has a photo/logo,
    // so the poster layout shows real team pic + logo + name.
    const preview =
      r.teams.find(t => t.photo || t.logo) || r.teams[0];

    const pName = String(preview.name || "");
    const pLogo = preview.logo ? `<img src="${escapeHtml(preview.logo)}" alt="">` : "⚡";

    let pOverlay = "";
    let pOverlayClass = "";

    if (!preview.photo) {
      if (preview.logo) {
        pOverlay = `<img src="${escapeHtml(preview.logo)}" alt="${escapeHtml(pName)} logo">`;
      } else {
        pOverlay = "Enter Champion Rush match scores first to reveal the Champion.";
        pOverlayClass = "scp-empty";
      }
    }

    $("soloChampionCard").innerHTML =
      photoBlock(preview.photo || "", pOverlay, pOverlayClass) +
      nameRow(pName, flagBadge(preview.country), pLogo);

    $("soloChampionStats").innerHTML = `
      <div class="scp-stats">
        ${statBox("TOTAL BOOYAH", 0, "BOOYAH")}
        ${statBox("TOTAL ELIMS", 0, "ELIMS")}
        ${statBox("TOTAL POINTS", 0, "POINTS")}
      </div>
    `;

    if ($("soloChampHint")) {
      $("soloChampHint").textContent =
        "Preview: showing a team from Rush Teams & Branding. Enter Rush match scores to show the real Champion.";
    }

    fitChampionPoster();
    return;
  }

  if ($("soloChampHint")) $("soloChampHint").textContent = "";

  const team = champion.team;
  const name = String(team.name || "");

  const overlay = team.photo
    ? ""
    : (team.logo ? `<img src="${escapeHtml(team.logo)}" alt="${escapeHtml(name)} logo">` : "🏆");

  const logoHtml = team.logo
    ? `<img src="${escapeHtml(team.logo)}" alt="">`
    : "⚡";

  const statusText = champion.rushBooyahMatch !== null
    ? "CHAMPION RUSH WINNER"
    : champion.rushEligible
      ? "ELIGIBLE • WAITING FOR BOOYAH"
      : "CURRENT LEADER";

  $("soloChampionCard").innerHTML =
    photoBlock(team.photo || "", overlay, team.photo || team.logo ? "" : "scp-emoji") +
    nameRow(name, flagBadge(team.country), logoHtml);

  $("soloChampionStats").innerHTML = `
    <div class="scp-stats">
      ${statBox("TOTAL BOOYAH", champion.booyah, "BOOYAH", statusText)}
      ${statBox("TOTAL ELIMS", champion.kills, "ELIMS")}
      ${statBox("TOTAL POINTS", champion.total, "POINTS")}
    </div>
  `;

  fitChampionPoster();
}


/* =====================================
   IMAGE UPLOAD + COMPRESSION
===================================== */

function compressImage(dataUrl, maxSize = 400, quality = 0.85) {
  return new Promise(resolve => {
    const img = new Image();

    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);

      try {
        let out = canvas.toDataURL("image/webp", quality);

        if (!out.startsWith("data:image/webp")) {
          out = canvas.toDataURL("image/jpeg", quality);
        }

        resolve(out);
      } catch (error) {
        resolve(dataUrl);
      }
    };

    img.onerror = () => resolve(dataUrl);

    img.src = dataUrl;
  });
}

function fileToData(file, callback, maxSize = 400) {
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select an image file.");
    return;
  }

  const reader = new FileReader();

  reader.onload = async () => {
    const compressed = await compressImage(reader.result, maxSize);
    callback(compressed);
  };

  reader.onerror = () => {
    alert("Could not read this image.");
  };

  reader.readAsDataURL(file);
}


/* =====================================
   PNG DOWNLOAD & PRINT
===================================== */

async function downloadPNG(elementId, fileName) {
  const target = $(elementId);

  if (!target) {
    alert("Download area not found.");
    return;
  }

  if (typeof html2canvas === "undefined") {
    alert("PNG export library is not loaded. Check your internet connection.");
    return;
  }

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const canvas = await html2canvas(target, {
      scale: 2,
      backgroundColor: "#080a10",
      useCORS: true,
      logging: false,
      onclone: doc => {
        doc.body.classList.add("no-anim");

        // champion poster is scaled on small screens: export at full 540px size
        doc.querySelectorAll(".scp-scale, .pt-scale").forEach(el => { el.style.transform = "none"; });
        doc.querySelectorAll("#scpFit, .pt-fit").forEach(el => { el.style.height = "auto"; });
      }
    });

    canvas.toBlob(blob => {
      if (!blob) {
        alert("Could not create PNG image.");
        return;
      }

      downloadBlob(blob, fileName);
    }, "image/png");

  } catch (error) {
    console.error("PNG export failed:", error);
    alert("PNG download failed. Please try again.");
  }
}

function printView(id) {
  const target = $(id);

  if (!target) return;

  document.querySelectorAll(".view").forEach(view => {
    view.classList.remove("printing");
  });

  target.classList.add("printing");

  window.addEventListener(
    "afterprint",
    () => target.classList.remove("printing"),
    { once: true }
  );

  window.print();
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = name;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


/* =====================================
   REFRESH ACTIVE VIEWS
===================================== */

function renderOverallIfVisible() {
  if ($("overallView")?.classList.contains("active")) renderOverall();
  if ($("podiumView")?.classList.contains("active")) renderPodium();
  if ($("rushOverallView")?.classList.contains("active")) renderRushOverall();
  if ($("rushPodiumView")?.classList.contains("active")) renderRushPodium();
  if ($("rushChampionView")?.classList.contains("active")) renderRushChampion();
  if ($("participantsView")?.classList.contains("active")) renderParticipants("normal");
  if ($("rushParticipantsView")?.classList.contains("active")) renderParticipants("rush");
}


/* =====================================
   EVENT HANDLERS
===================================== */

/* =====================================
   CHAMPION RUSH: TEAMS & BRANDING EVENTS
===================================== */

function bindRushBrandingEvents() {
  const refreshRush = () => {
    renderRushMatch();
    renderOverallIfVisible();
  };

  // Text fields
  [
    ["rushTournamentName", "tournamentName"],
    ["rushStageName", "stageName"],
    ["rushOrganizationName", "organizationName"]
  ].forEach(([id, key]) => {
    $(id)?.addEventListener("input", event => {
      state.rush[key] = event.target.value;

      saveSoon();
      refreshRush();
    });
  });

  // Logos + background
  $("rushTournamentLogo")?.addEventListener("change", event => {
    const file = event.target.files[0];
    event.target.value = "";

    fileToData(file, src => {
      state.rush.tournamentLogo = src;

      save();
      renderRushBranding();
      refreshRush();
    }, 400);
  });

  $("clearRushTournamentLogo")?.addEventListener("click", () => {
    state.rush.tournamentLogo = "";

    save();
    renderRushBranding();
    refreshRush();
  });

  $("rushOrgLogo")?.addEventListener("change", event => {
    const file = event.target.files[0];
    event.target.value = "";

    fileToData(file, src => {
      state.rush.orgLogo = src;

      save();
      renderRushBranding();
    }, 400);
  });

  $("clearRushOrgLogo")?.addEventListener("click", () => {
    state.rush.orgLogo = "";

    save();
    renderRushBranding();
  });

  $("rushPosterBackground")?.addEventListener("change", event => {
    const file = event.target.files[0];
    event.target.value = "";

    fileToData(file, src => {
      state.rush.posterBackground = src;

      save();
      applyPosterBackground();
    }, 1280);
  });

  $("clearRushPosterBg")?.addEventListener("click", () => {
    state.rush.posterBackground = "";

    save();
    applyPosterBackground();
  });

  // Sample names
  $("rushSampleTeams")?.addEventListener("click", () => {
    state.rush.teams.forEach((team, i) => {
      team.name = SAMPLE_NAMES[i] || team.name;
    });

    save();
    renderRushTeams();
    refreshRush();
  });

  // Rush team names
  $("rushTeamEditorGrid")?.addEventListener("input", event => {
    if (event.target.dataset.teamName !== undefined) {
      const index = Number(event.target.dataset.teamName);

      state.rush.teams[index].name = event.target.value;

      saveSoon();
      refreshRush();
    }
  });

  // Rush team country, logo & photo
  $("rushTeamEditorGrid")?.addEventListener("change", event => {
    const el = event.target;

    if (el.dataset.teamCountry !== undefined) {
      const index = Number(el.dataset.teamCountry);
      state.rush.teams[index].country = el.value;

      save();
      refreshRush();
      return;
    }

    if (el.dataset.teamLogo !== undefined) {
      const index = Number(el.dataset.teamLogo);
      const file = el.files[0];
      el.value = "";

      fileToData(file, src => {
        state.rush.teams[index].logo = src;

        save();
        renderRushTeams();
        refreshRush();
      }, 400);

      return;
    }

    if (el.dataset.teamPhoto !== undefined) {
      const index = Number(el.dataset.teamPhoto);
      const file = el.files[0];
      el.value = "";

      fileToData(file, src => {
        state.rush.teams[index].photo = src;

        save();
        renderRushTeams();
        refreshRush();
      }, 800);
    }
  });

  // Page buttons
  $("rushBrandingBackBtn")?.addEventListener("click", () => setView("rushSetup"));
  ["rushBrandingStartBtn", "rushBrandingStartBtn2"].forEach(id => {
    $(id)?.addEventListener("click", () => setView("rushMatch", 0));
  });
}

function bindEvents() {

  bindRushBrandingEvents();
  bindParticipantsEvents();

  // Home Sidebar Tabs
  document.querySelectorAll("[data-home-tab]").forEach(button => {
    button.addEventListener("click", () => {
      setHomeTab(button.dataset.homeTab);
    });
  });

  // Enter Normal Tour Setup from Home
  $("enterNormalTourBtn")?.addEventListener("click", () => {
    setView("setup");
  });

  // Open Champion Rush Setup (10 Matches)
  $("startRushInNormalBtn")?.addEventListener("click", () => {
    setView("rushSetup");
  });

  // Rush now has its own Teams & Branding page (separate from Normal Tour)
  $("rushToNormalSetupBtn")?.addEventListener("click", () => {
    setView("rushBranding");
  });

  $("startRushMatch1Btn")?.addEventListener("click", () => {
    setView("rushMatch", 0);
  });

  // Champion Rush target points sync (input + step buttons + presets)
  function updateRushTargetPoints(newVal) {
    const val = Math.max(1, Math.round(Number(newVal) || 1));
    state.rushTargetPoints = val;

    if ($("rushTargetPoints")) $("rushTargetPoints").value = val;
    if ($("rushSetupTargetInput")) $("rushSetupTargetInput").value = val;

    saveSoon();
    renderRushSetup();
    renderRushMatch();
    renderRushOverall();
    renderRushPodium();
    renderRushChampion();
  }

  ["rushTargetPoints", "rushSetupTargetInput"].forEach(id => {
    $(id)?.addEventListener("input", event => {
      if (event.target.value === "") return;
      updateRushTargetPoints(event.target.value);
    });

    $(id)?.addEventListener("blur", event => {
      updateRushTargetPoints(event.target.value || 80);
    });
  });

  document.querySelectorAll("[data-rush-step]").forEach(button => {
    button.addEventListener("click", () => {
      const delta = Number(button.dataset.rushStep) || 0;
      const current = Number(state.rushTargetPoints) || 80;
      updateRushTargetPoints(Math.max(1, current + delta));
    });
  });

  document.querySelectorAll("[data-rush-preset]").forEach(button => {
    button.addEventListener("click", () => {
      updateRushTargetPoints(button.dataset.rushPreset);
    });
  });

  // Home buttons
  $("homeTopBtn")?.addEventListener("click", () => setView("home"));
  $("backToHomeNav")?.addEventListener("click", () => setView("home"));
  $("backToHomeRushNav")?.addEventListener("click", () => setView("home"));

  // Normal Nav
  document.querySelectorAll(".nav-btn[data-view]").forEach(button => {
    button.addEventListener("click", () => {
      setView(button.dataset.view, button.dataset.match);
    });
  });

  // Rush Nav
  document.querySelectorAll(".nav-btn[data-rush-view]").forEach(button => {
    button.addEventListener("click", () => {
      setView(button.dataset.rushView, button.dataset.rushMatch);
    });
  });

  document.querySelectorAll("[data-goto]").forEach(button => {
    button.addEventListener("click", () => {
      setView(button.dataset.goto);
    });
  });

  document.querySelectorAll("[data-rush-goto]").forEach(button => {
    button.addEventListener("click", () => {
      setView(button.dataset.rushGoto);
    });
  });

  // Tournament information
  ["tournamentName", "stageName", "organizationName"].forEach(id => {
    if (!$(id)) return;

    $(id).addEventListener("input", event => {
      state[id] = event.target.value;

      saveSoon();
      renderMatch();
      renderRushMatch();
      renderOverallIfVisible();
    });
  });

  // Kill points
  $("killValue")?.addEventListener("input", event => {
    state.killValue = Math.max(0, Number(event.target.value) || 0);

    saveSoon();
    renderMatch();
    renderRushMatch();
    renderRushSetup();
    renderOverallIfVisible();
  });

  // Placement points
  $("placementGrid")?.addEventListener("input", event => {
    if (event.target.dataset.placement !== undefined) {
      const index = Number(event.target.dataset.placement);

      state.placement[index] = Math.max(0, Number(event.target.value) || 0);

      saveSoon();
      renderMatch();
      renderRushMatch();
      renderRushSetup();
      renderOverallIfVisible();
    }
  });

  // Team names
  $("teamEditorGrid")?.addEventListener("input", event => {
    if (event.target.dataset.teamName !== undefined) {
      const index = Number(event.target.dataset.teamName);

      state.teams[index].name = event.target.value;

      saveSoon();
      renderMatch();
      renderRushMatch();
      renderOverallIfVisible();
    }
  });

  // Team country, logo & photo
  $("teamEditorGrid")?.addEventListener("change", event => {
    const el = event.target;

    if (el.dataset.teamCountry !== undefined) {
      const index = Number(el.dataset.teamCountry);
      state.teams[index].country = el.value;

      save();
      renderMatch();
      renderRushMatch();
      renderOverallIfVisible();
      return;
    }

    if (el.dataset.teamLogo !== undefined) {
      const index = Number(el.dataset.teamLogo);
      const file = el.files[0];
      el.value = "";

      fileToData(file, src => {
        state.teams[index].logo = src;

        save();
        renderTeams();
        renderMatch();
        renderRushMatch();
        renderOverallIfVisible();
      }, 400);

      return;
    }

    if (el.dataset.teamPhoto !== undefined) {
      const index = Number(el.dataset.teamPhoto);
      const file = el.files[0];
      el.value = "";

      fileToData(file, src => {
        state.teams[index].photo = src;

        save();
        renderTeams();
        renderMatch();
        renderRushMatch();
        renderOverallIfVisible();
      }, 800);
    }
  });

  // Normal match position & kills
  $("scoreRows")?.addEventListener("change", event => {
    if (event.target.dataset.position !== undefined) {
      const index = Number(event.target.dataset.position);
      const nextPos = event.target.value === "" ? "" : Number(event.target.value);

      state.matches[currentMatch][index].position = nextPos;

      save();
      renderScoreRows();
      $("scoreRows")
        ?.querySelector(`[data-position="${index}"]`)
        ?.focus({ preventScroll: true });

      if ($("matchTable")) {
        $("matchTable").innerHTML = buildFfwsBoardHtml(currentMatch, state.matches);
      }
      renderOverallIfVisible();
    }
  });

  $("scoreRows")?.addEventListener("input", event => {
    if (event.target.dataset.kills !== undefined) {
      const index = Number(event.target.dataset.kills);

      state.matches[currentMatch][index].kills =
        Math.max(0, Number(event.target.value) || 0);

      saveSoon();
      if ($("matchTable")) {
        $("matchTable").innerHTML = buildFfwsBoardHtml(currentMatch, state.matches);
      }
      renderOverallIfVisible();
    }
  });

  // Rush 10-match position & kills
  $("rushScoreRows")?.addEventListener("change", event => {
    if (event.target.dataset.rushPosition !== undefined) {
      const index = Number(event.target.dataset.rushPosition);
      const nextPos = event.target.value === "" ? "" : Number(event.target.value);

      state.rushMatches[currentRushMatch][index].position = nextPos;

      save();
      renderRushScoreRows();
      $("rushScoreRows")
        ?.querySelector(`[data-rush-position="${index}"]`)
        ?.focus({ preventScroll: true });

      if ($("rushMatchTable")) {
        $("rushMatchTable").innerHTML = buildFfwsBoardHtml(currentRushMatch, state.rushMatches);
      }
      renderOverallIfVisible();
    }
  });

  $("rushScoreRows")?.addEventListener("input", event => {
    if (event.target.dataset.rushKills !== undefined) {
      const index = Number(event.target.dataset.rushKills);

      state.rushMatches[currentRushMatch][index].kills =
        Math.max(0, Number(event.target.value) || 0);

      saveSoon();
      if ($("rushMatchTable")) {
        $("rushMatchTable").innerHTML = buildFfwsBoardHtml(currentRushMatch, state.rushMatches);
      }
      renderOverallIfVisible();
    }
  });

  // Branding uploads & clear buttons
  $("tournamentLogo")?.addEventListener("change", event => {
    const file = event.target.files[0];
    event.target.value = "";

    fileToData(file, src => {
      state.tournamentLogo = src;

      save();
      renderBranding();
      renderMatch();
      renderRushMatch();
      renderOverallIfVisible();
    }, 400);
  });

  $("orgLogo")?.addEventListener("change", event => {
    const file = event.target.files[0];
    event.target.value = "";

    fileToData(file, src => {
      state.orgLogo = src;

      save();
      renderBranding();
    }, 400);
  });

  $("posterBackground")?.addEventListener("change", event => {
    const file = event.target.files[0];
    event.target.value = "";

    fileToData(file, src => {
      state.posterBackground = src;

      save();
      applyPosterBackground();
    }, 1280);
  });

  $("clearPosterBg")?.addEventListener("click", () => {
    state.posterBackground = "";
    save();
    applyPosterBackground();
  });

 document.querySelector(".brand")?.addEventListener("click", event => {
    event.preventDefault();
    if (!isLoggedIn()) return;
    setView("home");
  });

  $("clearTournamentLogo")?.addEventListener("click", () => {
    state.tournamentLogo = "";
    save();
    renderBranding();
    renderMatch();
    renderRushMatch();
    renderPodium();
    renderRushPodium();
    renderRushChampion();
  });

  $("clearOrgLogo")?.addEventListener("click", () => {
    state.orgLogo = "";
    save();
    renderBranding();
  });

  // Standard rules
  $("standardRules")?.addEventListener("click", () => {
    state.placement = [...DEFAULT_PLACEMENT];
    state.killValue = 1;

    renderPlacement();
    if ($("killValue")) $("killValue").value = 1;

    save();
    renderMatch();
    renderRushMatch();
    renderRushSetup();
    renderOverallIfVisible();
  });

  // Sample teams
  $("sampleTeams")?.addEventListener("click", () => {
    state.teams.forEach((team, i) => {
      team.name = SAMPLE_NAMES[i] || team.name;
    });

    save();
    renderTeams();
    renderMatch();
    renderRushMatch();
    renderOverallIfVisible();
  });

  // Normal match navigation
  $("startMatchBtn")?.addEventListener("click", () => setView("match", 0));
  $("backSetupBtn")?.addEventListener("click", () => setView("setup"));
  $("nextMatchBtn")?.addEventListener("click", () => {
    if (currentMatch < 7) {
      setView("match", currentMatch + 1);
    } else {
      setView("overall");
    }
  });

  // Rush 10-match navigation
  $("prevRushMatchBtn")?.addEventListener("click", () => {
    if (currentRushMatch > 0) {
      setView("rushMatch", currentRushMatch - 1);
    } else {
      setView("rushSetup");
    }
  });

  $("nextRushMatchBtn")?.addEventListener("click", () => {
    if (currentRushMatch < 9) {
      setView("rushMatch", currentRushMatch + 1);
    } else {
      setView("rushOverall");
    }
  });

  // Clear current normal match
  $("clearMatchBtn")?.addEventListener("click", () => {
    if (!confirm(`Clear Match ${currentMatch + 1} scores?`)) return;

    state.matches[currentMatch] = blankMatch();
    save();
    renderMatch();
    renderOverallIfVisible();
  });

  // Clear current rush match
  $("clearRushMatchBtn")?.addEventListener("click", () => {
    if (!confirm(`Clear Rush Match ${currentRushMatch + 1} scores?`)) return;

    state.rushMatches[currentRushMatch] = blankMatch();
    save();
    renderRushMatch();
    renderOverallIfVisible();
  });

  // Print buttons (Normal + Rush)
  $("printMatchBtn")?.addEventListener("click", () => printView("matchView"));
  $("printOverallBtn")?.addEventListener("click", () => {
    renderOverall();
    printView("overallView");
  });
  $("printPodiumBtn")?.addEventListener("click", () => {
    renderPodium();
    printView("podiumView");
  });

  $("printRushMatchBtn")?.addEventListener("click", () => printView("rushMatchView"));
  $("printRushOverallBtn")?.addEventListener("click", () => {
    renderRushOverall();
    printView("rushOverallView");
  });
  $("printRushPodiumBtn")?.addEventListener("click", () => {
    renderRushPodium();
    printView("rushPodiumView");
  });
  $("printRushChampionBtn")?.addEventListener("click", () => {
    renderRushChampion();
    printView("rushChampionView");
  });

  // PNG download buttons (Normal + Rush)
  $("downloadMatchPngBtn")?.addEventListener("click", () => {
    downloadPNG("matchPoster", `Match-${currentMatch + 1}-Standing.png`);
  });

  $("downloadOverallPngBtn")?.addEventListener("click", () => {
    renderOverall();
    downloadPNG("overallPoster", "Overall-Standing.png");
  });

  $("downloadPodiumPngBtn")?.addEventListener("click", () => {
    renderPodium();
    downloadPNG("podiumPoster", "Top-3-Winners.png");
  });

  $("downloadRushMatchPngBtn")?.addEventListener("click", () => {
    downloadPNG("rushMatchPoster", `Rush-Match-${currentRushMatch + 1}-Standing.png`);
  });

  $("downloadRushOverallPngBtn")?.addEventListener("click", () => {
    renderRushOverall();
    downloadPNG("rushOverallPoster", "Champion-Rush-Overall.png");
  });

  $("downloadRushPodiumPngBtn")?.addEventListener("click", () => {
    renderRushPodium();
    downloadPNG("rushPodiumPoster", "Champion-Rush-Top-3.png");
  });

  $("downloadRushChampionPngBtn")?.addEventListener("click", () => {
    renderRushChampion();
    downloadPNG("rushChampionPoster", "Champion-Rush-Champion.png");
  });

  // Backup
  $("backupBtn")?.addEventListener("click", () => {
    const blob = new Blob(
      [JSON.stringify(state, null, 2)],
      { type: "application/json" }
    );

    const slug = String(tournamentName(currentSlot) || "tournament")
      .trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "tournament";

    downloadBlob(blob, `ff-tournament-${currentSlot || 0}-${slug}-backup.json`);
  });

  // Restore
  $("restoreInput")?.addEventListener("change", event => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        state = normalizeState(imported);

        save();
        renderAll();

        alert("Backup restored successfully.");
      } catch (error) {
        console.error(error);
        alert("Invalid backup file.");
      }

      event.target.value = "";
    };

    reader.readAsText(file);
  });

  // Reset EVERYTHING
  $("resetBtn")?.addEventListener("click", () => {
    if (!currentSlot) return;

    const ok = confirm(
      `Reset ${tournamentLabel(currentSlot)}?\n\n` +
      "All scores, team names, flags, logos, photos, branding and point rules " +
      "of THIS tournament will go back to the original default.\n" +
      "Your other tournaments are not touched.\n\n" +
      "Tip: click Backup first if you may need this data later."
    );

    if (!ok) return;

    clearTimeout(saveTimer);
    saveTimer = null;

    try {
      localStorage.removeItem(currentStorageKey());
    } catch (error) {
      console.error("Could not clear saved data:", error);
    }

    state = defaultState();
    currentMatch = 0;
    currentRushMatch = 0;
    activeHomeTab = "normal";

    save();
    renderAll();
    setView("home");
  });
}


/* =====================================
   RENDER ALL
===================================== */

function renderAll() {
  renderBranding();
  renderPlacement();
  renderTeams();
  renderRushTeams();
  renderMatch();
  renderOverall();
  renderPodium();
  renderRushSetup();
  renderRushMatch();
  renderRushOverall();
  renderRushPodium();
  renderRushChampion();
  renderParticipants("normal");
  renderParticipants("rush");
  syncLightningOverlays();
}


/* =========================================
   ATTACH ZIG-ZAG LIGHTNING OVERLAYS
========================================= */

function lightningOverlayMarkup(seed = 0) {
  const shift = (seed % 5) * 12;
  return `
    <div class="electric-bolt-layer" aria-hidden="true">
      <svg viewBox="0 0 200 100" preserveAspectRatio="none">
        <path class="bolt-arc" d="M ${18 + shift},0 L ${42 + shift},24 L ${29 + shift},37 L ${64 + shift},68 L ${49 + shift},81 L ${78 + shift},100"></path>
        <path class="bolt-core" d="M ${18 + shift},0 L ${42 + shift},24 L ${29 + shift},37 L ${64 + shift},68 L ${49 + shift},81 L ${78 + shift},100"></path>
        <path class="bolt-arc" d="M ${145 - shift},0 L ${122 - shift},28 L ${138 - shift},42 L ${102 - shift},74 L ${118 - shift},86 L ${94 - shift},100"></path>
        <path class="bolt-core" d="M ${145 - shift},0 L ${122 - shift},28 L ${138 - shift},42 L ${102 - shift},74 L ${118 - shift},86 L ${94 - shift},100"></path>
      </svg>
    </div>
  `;
}

function syncLightningOverlays() {
  const targets = document.querySelectorAll(
    ".total-row.top, .total-champ, .solo-champ-card, .ffws-booyah-box"
  );

  targets.forEach((el, idx) => {
    if (!el.querySelector(".electric-bolt-layer")) {
      el.insertAdjacentHTML("beforeend", lightningOverlayMarkup(idx));
    }
  });
}


/* =========================================
   INSTANT WEB <-> LIVE STREAM AUTO-SYNC
========================================= */

const LIVE_CHANNEL_NAME = "ff_point_table_live_channel";
let liveChannel = null;

try {
  if ("BroadcastChannel" in window) {
    liveChannel = new BroadcastChannel(LIVE_CHANNEL_NAME);
  }
} catch (err) {
  liveChannel = null;
}

const LIVE_HASH_MAP = {
  "#live-match": { view: "match", match: () => currentMatch, label: "Live Match" },
  "#live-overall": { view: "overall", label: "Live Overall" },
  "#live-podium": { view: "podium", label: "Live Top 3" },
  "#live-rush-match": { view: "rushMatch", match: () => currentRushMatch, label: "Live Rush Match" },
  "#live-rush-overall": { view: "rushOverall", label: "Live Rush Overall" },
  "#live-rush-podium": { view: "rushPodium", label: "Live Rush Top 3" },
  "#live-champion": { view: "rushChampion", label: "Live Champion" }
};

function applyLiveHashMode() {
  const config = LIVE_HASH_MAP[window.location.hash];
  const isLive = Boolean(config);

  document.body.classList.toggle("live-overlay-mode", isLive);

  if (isLive) {
    const matchIdx = typeof config.match === "function" ? config.match() : config.match;
    setView(config.view, matchIdx);
    requestAnimationFrame(syncLightningOverlays);
  }

}

function refreshFromExternalUpdate() {
  load();
  renderAll();
  applyLiveHashMode();
  requestAnimationFrame(syncLightningOverlays);
}

function broadcastStateUpdate() {
  const payload = {
    type: "STATE_UPDATED",
    slot: currentSlot,
    currentMatch,
    currentRushMatch,
    ts: Date.now()
  };

  if (liveChannel) {
    try {
      liveChannel.postMessage(payload);
    } catch (err) {
      console.warn("BroadcastChannel post failed:", err);
    }
  }

  if (window.location.hash && LIVE_HASH_MAP[window.location.hash]) {
    renderAll();
    applyLiveHashMode();
  }
}

if (liveChannel) {
  liveChannel.onmessage = event => {
    if (event?.data?.type === "STATE_UPDATED") {
      // only follow updates of the tournament that is open in THIS window
      if (!currentSlot || event.data.slot !== currentSlot) return;

      if (typeof event.data.currentMatch === "number") {
        currentMatch = event.data.currentMatch;
      }
      if (typeof event.data.currentRushMatch === "number") {
        currentRushMatch = event.data.currentRushMatch;
      }
      refreshFromExternalUpdate();
    }
  };
}

document.addEventListener("input", event => {
  const id = event.target?.id || "";
  const isScoreOrTarget =
    event.target?.matches?.("[data-kills], [data-rush-kills]") ||
    id === "rushTargetPoints" ||
    id === "rushSetupTargetInput";

  if (isScoreOrTarget && liveChannel) {
    save();
  }
});

window.addEventListener("hashchange", () => {
  applyLiveHashMode();
});

window.addEventListener("storage", event => {
  if (currentSlot && event.key === currentStorageKey()) {
    refreshFromExternalUpdate();
  }
});

function getLiveUrl(hashKey) {
  // live windows must know which tournament to show
  const url = new URL(window.location.href);
  url.hash = "";
  if (currentSlot) url.searchParams.set("t", String(currentSlot));

  return `${url.toString()}${hashKey}`;
}

function openLivePopup(hashKey) {
  const url = getLiveUrl(hashKey);
  window.open(url, "_blank", "noopener,noreferrer");
}

(function initLiveControls() {
  if (!document.body) return;

  const previewPanels = document.querySelectorAll(".preview-panel");
  previewPanels.forEach(panel => {
    if (panel.querySelector(".live-sync-toolbar")) return;

    const isRush = Boolean(panel.closest("#rushMatchView"));
    const bar = document.createElement("div");
    bar.className = "live-sync-toolbar";
    bar.innerHTML = `
      <span>⚡ LIVE STREAM SYNC</span>
      <button type="button" class="btn btn-quiet btn-small" data-open-live="${isRush ? "#live-rush-match" : "#live-match"}">
        ↗ Open Live Match
      </button>
      <button type="button" class="btn btn-quiet btn-small" data-open-live="${isRush ? "#live-rush-overall" : "#live-overall"}">
        ↗ Open Live Overall
      </button>
      <button type="button" class="btn btn-quiet btn-small" data-open-live="#live-champion">
        ↗ Open Live Champion
      </button>
    `;
    panel.appendChild(bar);
  });

  document.addEventListener("click", event => {
    const liveBtn = event.target.closest("[data-open-live]");
    if (liveBtn) {
      openLivePopup(liveBtn.dataset.openLive);
    }
    requestAnimationFrame(syncLightningOverlays);
  });

  document.addEventListener("change", () => {
    requestAnimationFrame(syncLightningOverlays);
  });

  const exitBar = document.createElement("div");
  exitBar.className = "live-exit-bar";
  exitBar.innerHTML = `<button type="button" class="btn btn-quiet btn-small" id="exitLiveOverlayBtn">Exit Live View</button>`;
  document.body.appendChild(exitBar);

  $("exitLiveOverlayBtn")?.addEventListener("click", () => {
    history.replaceState(null, "", window.location.pathname + window.location.search);
    document.body.classList.remove("live-overlay-mode");
    setView("home");
  });
})();


/* =====================================
   ACCOUNTS: LOGIN, ROLES AND ADMIN PANEL

   Roles
   - Main Admin : JIN-WOO (default). Can do everything.
   - Co-Admin   : up to 3, made / removed ONLY by the Main Admin. Sees the Admin Panel
                  (read-only overview) and every tournament.
   - Member     : sees only the tournaments the Main Admin gave to them. No Admin Panel.

   There is no sign-up and no "forgot password": only the Main Admin creates accounts and
   changes their ID / password.

   BACKEND
   All account work goes through the AuthBackend object below. Today it keeps accounts in this
   browser (localStorage). To use a Google Sheet later, replace the methods of AuthBackend with
   calls to your Google Apps Script web app - the rest of the app does not need to change.
===================================== */

const ROLE_MAIN = "main";
const ROLE_CO = "co";
const ROLE_MEMBER = "member";
const MAX_CO_ADMINS = 3;
const ID_PATTERN = /^[A-Za-z0-9._-]{3,30}$/;
const SESSION_KEY = "ffpts:session2";
const LOCK_KEY = "ffpts:lock";

const DEFAULT_MAIN_ADMIN = {
  id: "JIN-WOO",
  password: "10122394"
};

let sessionUser = null;   // { id, role, tours, ver }  (the person who is logged in)
let pendingSlot = null;   // tournament requested by a ?t= link, opened after login
let loginMode = "login";  // "login" | "setup"

const sha256Encoder = new TextEncoder();
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

/* Small pure-JS SHA-256 (works on http:// and file:// where crypto.subtle is missing) */
function sha256Hex(message) {
  const bytes = sha256Encoder.encode(message);
  const length = bytes.length;
  const padded = new Uint8Array(((length + 9 + 63) >> 6) << 6);

  padded.set(bytes);
  padded[length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 4, (length * 8) >>> 0);
  view.setUint32(padded.length - 8, Math.floor((length * 8) / 4294967296));

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);

    for (let i = 16; i < 64; i++) {
      const a = w[i - 15];
      const b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;

      h = g; g = f; f = e; e = (d + t1) | 0;
      d = c; c = b; b = a; a = (t1 + t2) | 0;
    }

    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map(value => (value >>> 0).toString(16).padStart(8, "0"))
    .join("");
}

function newSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

function hashPassword(password, salt) {
  let hash = sha256Hex(`${salt}:${password}`);

  for (let i = 0; i < 3000; i++) {
    hash = sha256Hex(hash + salt + password);
  }

  return hash;
}

function makeCredential(id, password, previousVersion = 0) {
  const salt = newSalt();

  return {
    id: id.trim(),
    salt,
    hash: hashPassword(password, salt),
    ver: Number(previousVersion || 0) + 1
  };
}

function checkCredential(credential, id, password) {
  return Boolean(
    credential &&
    credential.id.toLowerCase() === String(id).trim().toLowerCase() &&
    hashPassword(String(password), credential.salt) === credential.hash
  );
}

/* ---- too many wrong tries ---- */

function lockSeconds(key) {
  const entry = readJson(LOCK_KEY, {})[key];
  return entry && entry.until > Date.now() ? Math.ceil((entry.until - Date.now()) / 1000) : 0;
}

function registerFail(key) {
  const all = readJson(LOCK_KEY, {});
  const entry = all[key] || { count: 0, until: 0 };

  entry.count += 1;

  if (entry.count >= 5) {
    entry.count = 0;
    entry.until = Date.now() + 30000;
  }

  all[key] = entry;

  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify(all));
  } catch (error) {
    // not important
  }
}

function clearFails(key) {
  const all = readJson(LOCK_KEY, {});
  delete all[key];

  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify(all));
  } catch (error) {
    // not important
  }
}

/* ---- small UI helpers ---- */

let toastTimer = null;

function showToast(message) {
  let toast = $("appToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "appToast";
    toast.className = "app-toast";
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

let authModal = null;

function showAuthModal({ title, sub = "", fields, submitLabel = "Continue", onSubmit }) {
  const overlay = $("authOverlay");
  if (!overlay) return;

  $("authTitle").textContent = title;
  $("authSub").textContent = sub;
  $("authError").textContent = "";
  $("authSubmit").textContent = submitLabel;

  $("authFields").innerHTML = fields.map(field => `
    <label class="field-label">
      ${escapeHtml(field.label)}
      <input name="${escapeHtml(field.name)}" type="${field.type || "text"}"
             autocomplete="${field.autocomplete || "off"}"
             ${field.value ? `value="${escapeHtml(field.value)}"` : ""}>
    </label>
  `).join("");

  authModal = { onSubmit };
  overlay.hidden = false;

  setTimeout(() => overlay.querySelector("input")?.focus(), 30);
}

function closeAuthModal() {
  if ($("authOverlay")) $("authOverlay").hidden = true;
  authModal = null;
}


function roleLabel(role) {
  return role === ROLE_MAIN ? "Main Admin" : role === ROLE_CO ? "Co-Admin" : "Member";
}

function isLoggedIn() {
  return Boolean(sessionUser);
}

function isMain() {
  return sessionUser?.role === ROLE_MAIN;
}

function isAdminRole() {
  return sessionUser?.role === ROLE_MAIN || sessionUser?.role === ROLE_CO;
}

function canOpenTournament(n) {
  return isAdminRole() || Boolean(sessionUser?.tours?.includes(Number(n)));
}

function cleanTours(list) {
  const seen = new Set();

  (Array.isArray(list) ? list : []).forEach(value => {
    const n = Number(value);
    if (Number.isInteger(n) && n >= 1 && n <= SLOT_COUNT) seen.add(n);
  });

  return Array.from(seen).sort((a, b) => a - b);
}

/* ---------- AuthBackend (local browser version) ---------- */

const AuthBackend = {
  name: "local-browser",
  KEY: "ffpts:users",

  read() {
    const data = readJson(this.KEY, null);
    return Array.isArray(data?.users) ? data.users : [];
  },

  write(users) {
    try {
      localStorage.setItem(this.KEY, JSON.stringify({ users }));
      return true;
    } catch (error) {
      return false;
    }
  },

  pub(user) {
    return { id: user.id, role: user.role, tours: cleanTours(user.tours), ver: user.ver };
  },

  find(users, id) {
    const wanted = String(id).trim().toLowerCase();
    return users.findIndex(user => user.id.toLowerCase() === wanted);
  },

  /* the person who asks must be the real, current Main Admin */
  actorIsMain(users, actor) {
    const stored = users.find(user => user.id === actor?.id);
    return Boolean(stored && stored.ver === actor.ver && stored.role === ROLE_MAIN);
  },

  async init() {
    // convert the older "login per tournament" settings into accounts (once)
    if (!this.read().length) {
      const old = readJson("ffpts:auth", null);
      if (old?.admin?.hash) {
        const users = [{ ...old.admin, role: ROLE_MAIN, tours: [], ver: old.admin.ver || 1 }];

        Object.entries(old.slots || {}).forEach(([slot, credential]) => {
          if (!credential?.hash || this.find(users, credential.id) !== -1) return;
          users.push({ ...credential, role: ROLE_MEMBER, tours: cleanTours([slot]), ver: credential.ver || 1 });
        });

        this.write(users);
      }
    }

    // Ensure default Main Admin (JIN-WOO) exists if no Main Admin is present
    const currentUsers = this.read();
    if (!currentUsers.some(user => user.role === ROLE_MAIN)) {
      const defaultId = String(DEFAULT_MAIN_ADMIN.id || "JIN-WOO").trim();
      const defaultPass = String(DEFAULT_MAIN_ADMIN.password || "10122394");

      if (ID_PATTERN.test(defaultId) && defaultPass.length >= 6) {
        const mainUser = {
          ...makeCredential(defaultId, defaultPass),
          role: ROLE_MAIN,
          tours: []
        };

        const filtered = currentUsers.filter(u => u.id.toLowerCase() !== defaultId.toLowerCase());
        this.write([mainUser, ...filtered]);
      }
    }
  },

  async needsSetup() {
    return false;
  },

  async setupMainAdmin() {
    return { ok: false, error: "Main Admin setup is disabled." };
  },

  async login(id, password) {
    const users = this.read();
    const user = users[this.find(users, id)];

    if (!user || !checkCredential(user, id, password)) {
      return { ok: false, error: "Wrong ID or password." };
    }

    return { ok: true, user: this.pub(user) };
  },

  async restore(token) {
    const users = this.read();
    const user = users.find(u => u.id === token?.id);

    return user && user.ver === token.ver ? this.pub(user) : null;
  },

  async listUsers() {
    return this.read().map(user => this.pub(user));
  },

  async createUser(actor, { id, password, role, tours }) {
    const users = this.read();

    if (!this.actorIsMain(users, actor)) return { ok: false, error: "Only the Main Admin can create accounts." };
    if (role !== ROLE_CO && role !== ROLE_MEMBER) return { ok: false, error: "Wrong role." };
    if (!ID_PATTERN.test(String(id).trim())) return { ok: false, error: "ID: 3-30 letters, numbers, . _ -" };
    if (this.find(users, id) !== -1) return { ok: false, error: "This ID is already used." };
    if (String(password).length < 4) return { ok: false, error: "Password needs at least 4 characters." };

    if (role === ROLE_CO && users.filter(u => u.role === ROLE_CO).length >= MAX_CO_ADMINS) {
      return { ok: false, error: `There can be only ${MAX_CO_ADMINS} Co-Admins.` };
    }

    const user = {
      ...makeCredential(String(id), String(password)),
      role,
      tours: role === ROLE_MEMBER ? cleanTours(tours) : []
    };

    users.push(user);

    return this.write(users) ? { ok: true, user: this.pub(user) } : { ok: false, error: "Browser storage is full." };
  },

  /* patch: { newId?, password?, tours?, role?, currentPassword? (only for the Main Admin's own account) } */
  async updateUser(actor, id, patch) {
    const users = this.read();

    if (!this.actorIsMain(users, actor)) return { ok: false, error: "Only the Main Admin can change accounts." };

    const index = this.find(users, id);
    if (index === -1) return { ok: false, error: "Account not found." };

    const user = users[index];
    const isSelf = user.role === ROLE_MAIN;

    if (isSelf && !checkCredential(user, user.id, patch.currentPassword || "")) {
      return { ok: false, error: "Current password is wrong." };
    }

    if (patch.newId !== undefined) {
      const newId = String(patch.newId).trim();

      if (!ID_PATTERN.test(newId)) return { ok: false, error: "ID: 3-30 letters, numbers, . _ -" };

      const other = this.find(users, newId);
      if (other !== -1 && other !== index) return { ok: false, error: "This ID is already used." };
    }

    if (patch.password !== undefined && patch.password !== "") {
      if (String(patch.password).length < (isSelf ? 6 : 4)) {
        return { ok: false, error: `Password needs at least ${isSelf ? 6 : 4} characters.` };
      }
    }

    if (patch.role !== undefined && !isSelf) {
      if (patch.role !== ROLE_CO && patch.role !== ROLE_MEMBER) return { ok: false, error: "Wrong role." };

      const coCount = users.filter((u, i) => u.role === ROLE_CO && i !== index).length;

      if (patch.role === ROLE_CO && coCount >= MAX_CO_ADMINS) {
        return { ok: false, error: `There can be only ${MAX_CO_ADMINS} Co-Admins.` };
      }
    }

    // apply
    let updated = { ...user };
    const newId = patch.newId !== undefined ? String(patch.newId).trim() : user.id;

    if (patch.password) {
      updated = { ...updated, ...makeCredential(newId, String(patch.password), user.ver) };
    } else {
      updated.id = newId;
      updated.ver = (user.ver || 0) + 1;
    }

    if (patch.role !== undefined && !isSelf) updated.role = patch.role;
    if (patch.tours !== undefined) updated.tours = cleanTours(patch.tours);
    if (updated.role !== ROLE_MEMBER) updated.tours = [];

    users[index] = updated;

    return this.write(users) ? { ok: true, user: this.pub(updated) } : { ok: false, error: "Browser storage is full." };
  },

  async deleteUser(actor, id) {
    const users = this.read();

    if (!this.actorIsMain(users, actor)) return { ok: false, error: "Only the Main Admin can delete accounts." };

    const index = this.find(users, id);
    if (index === -1) return { ok: false, error: "Account not found." };
    if (users[index].role === ROLE_MAIN) return { ok: false, error: "The Main Admin cannot be deleted." };

    users.splice(index, 1);
    this.write(users);

    return { ok: true };
  },

  async exportData(actor) {
    const users = this.read();

    return this.actorIsMain(users, actor)
      ? { ok: true, data: { type: "ffpts-accounts", users } }
      : { ok: false, error: "Only the Main Admin can export accounts." };
  },

  async importData(actor, data) {
    const users = this.read();

    if (!this.actorIsMain(users, actor)) return { ok: false, error: "Only the Main Admin can import accounts." };

    const incoming = data?.type === "ffpts-accounts" && Array.isArray(data.users) ? data.users : null;

    const valid = incoming &&
      incoming.every(u => u && typeof u.id === "string" && u.hash && u.salt && [ROLE_MAIN, ROLE_CO, ROLE_MEMBER].includes(u.role)) &&
      incoming.filter(u => u.role === ROLE_MAIN).length === 1 &&
      incoming.filter(u => u.role === ROLE_CO).length <= MAX_CO_ADMINS;

    if (!valid) return { ok: false, error: "This is not a valid accounts file." };

    this.write(incoming);

    return { ok: true };
  }
};

/* ---------- session (this tab only) ---------- */

function readSessionToken() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
  } catch (error) {
    return null;
  }
}

function writeSessionToken(user) {
  try {
    if (user) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: user.id, ver: user.ver }));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch (error) {
    // not important
  }
}

function renderUserChip() {
  const chip = $("userChip");
  const logout = $("logoutTopBtn");

  if (chip) {
    chip.textContent = sessionUser ? `👤 ${sessionUser.id} · ${roleLabel(sessionUser.role)}` : "";
  }

  if (logout) logout.hidden = !sessionUser;
}

function startSession(user) {
  sessionUser = user;
  writeSessionToken(user);
  renderUserChip();
}

/* leave everything: nobody stays inside a tournament after logout */
function logout(message) {
  if (currentSlot && saveTimer) save();

  clearTimeout(saveTimer);
  saveTimer = null;

  sessionUser = null;
  writeSessionToken(null);
  pendingSlot = null;
  currentSlot = null;
  state = defaultState();

  renderUserChip();
  updateTourLabel();
  renderAll();
  showLogin();

  if (message) showToast(message);
}

/* the account was changed by the Main Admin (maybe in another tab) */
async function revalidateSession() {
  if (!sessionUser) return;

  const user = await AuthBackend.restore({ id: sessionUser.id, ver: sessionUser.ver });

  if (!user) {
    logout("Your account was changed. Please login again.");
  } else {
    sessionUser = user;
  }
}

/* ---------- login page ---------- */

async function showLogin() {
  const setup = await AuthBackend.needsSetup();
  renderLoginForm(setup ? "setup" : "login");

  setView("login");
  playEnter($("loginView"));

  setTimeout(() => $("loginFields")?.querySelector("input")?.focus(), 60);
}

function renderLoginForm(mode) {
  loginMode = mode;

  const fields = mode === "setup"
    ? [
        { name: "id", label: "Main Admin ID", type: "text", auto: "username" },
        { name: "password", label: "Password (min 6 characters)", type: "password", auto: "new-password" },
        { name: "confirm", label: "Confirm password", type: "password", auto: "new-password" }
      ]
    : [
        { name: "id", label: "ID", type: "text", auto: "username" },
        { name: "password", label: "Password", type: "password", auto: "current-password" }
      ];

  $("loginTitle").textContent = mode === "setup" ? "Create the Main Admin" : "Login";
  $("loginSub").textContent = mode === "setup"
    ? "First-time setup. This account controls everything. Write the password down: it cannot be recovered."
    : "Enter your ID and password.";
  $("loginSubmit").textContent = mode === "setup" ? "Create Main Admin" : "Login";
  $("loginNote").hidden = mode === "setup";
  $("loginError").textContent = "";

  $("loginFields").innerHTML = fields.map(field => `
    <label class="field-label">
      ${escapeHtml(field.label)}
      <input name="${field.name}" type="${field.type}" autocomplete="${field.auto}">
    </label>
  `).join("");
}

function finishLogin(user) {
  startSession(user);

  const slot = pendingSlot;
  pendingSlot = null;

  if (slot && canOpenTournament(slot)) {
    openTournament(slot);
  } else {
    showTournaments();
  }
}

async function submitLogin(values) {
  const id = String(values.id || "").trim();
  const password = String(values.password || "");

  if (loginMode === "setup") {
    if (password !== values.confirm) return "The two passwords are not the same.";

    const result = await AuthBackend.setupMainAdmin(id, password);
    if (!result.ok) return result.error;

    finishLogin(result.user);
    showToast("Main Admin created.");
    return null;
  }

  if (!id || !password) return "Please enter your ID and password.";

  const key = `login:${id.toLowerCase()}`;
  const wait = lockSeconds(key);
  if (wait) return `Too many wrong tries. Try again in ${wait} seconds.`;

  const result = await AuthBackend.login(id, password);

  if (!result.ok) {
    registerFail(key);
    return result.error;
  }

  clearFails(key);
  finishLogin(result.user);
  return null;
}

/* ---------- picker admin button ---------- */

function renderPickerAdminBar() {
  const bar = $("pickerAdminBar");
  if (!bar) return;

  bar.innerHTML = isAdminRole()
    ? `<button type="button" class="btn btn-gold" data-admin-act="panel">🛡 Admin Panel</button>`
    : "";
}

/* ---------- typed confirmation ---------- */

function confirmTyped({ title, sub, word, onOk }) {
  showAuthModal({
    title,
    sub,
    fields: [{ name: "typed", label: `Type ${word} to confirm` }],
    submitLabel: "Confirm",
    onSubmit: values => {
      if (String(values.typed).trim() !== word) return `Please type ${word} exactly.`;

      closeAuthModal();
      onOk();
      return null;
    }
  });
}

/* ---------- reset tournaments (Main Admin) ---------- */

function resetAllTournaments() {
  confirmTyped({
    title: "Reset ALL tournaments",
    sub: "The scores, teams, logos, photos and branding of all 5 tournaments will be deleted. Their names and logos stay.",
    word: "RESET",
    onOk: () => {
      for (let n = 1; n <= SLOT_COUNT; n++) {
        try {
          localStorage.removeItem(slotKey(n));
        } catch (error) {
          console.error(error);
        }
      }

      slotTimes = {};
      saveSlotTimes();

      clearTimeout(saveTimer);
      saveTimer = null;
      state = defaultState();
      renderAll();

      renderAdmin();
      showToast("All tournaments were reset.");
    }
  });
}

/* ---------- Admin Panel ---------- */

function showAdmin() {
  if (!isAdminRole()) {
    showToast("Only admins can open the Admin Panel.");
    return;
  }

  renderAdmin();
  setView("admin");
  playEnter($("adminView"));
}

function randomPassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);

  return Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
}

function toursCheckboxes(selected) {
  let html = "";

  for (let n = 1; n <= SLOT_COUNT; n++) {
    html += `
      <label class="adm-tour">
        <input type="checkbox" data-tour="${n}" ${selected.includes(n) ? "checked" : ""}>
        <span>T${n} · ${escapeHtml(tournamentName(n))}</span>
      </label>
    `;
  }

  return html;
}

function userRowHtml(user) {
  const isMember = user.role === ROLE_MEMBER;
  const coCount = user._coCount;

  return `
    <div class="adm-row adm-user ${isMember ? "is-member" : ""}" data-user="${escapeHtml(user.id)}">
      <div class="adm-slot">
        <strong>${escapeHtml(user.id)}</strong>
        <em class="tour-chip">${roleLabel(user.role)}</em>
      </div>

      <input class="adm-input" data-u-id value="${escapeHtml(user.id)}" autocomplete="off" placeholder="ID">

      <div class="adm-pass">
        <input class="adm-input" data-u-pass type="password" autocomplete="new-password"
               placeholder="New password (leave empty to keep)">
        <button type="button" class="btn btn-quiet btn-small" data-act="show" title="Show / hide">👁</button>
        <button type="button" class="btn btn-quiet btn-small" data-act="gen" title="Generate a password">🎲</button>
      </div>

      <div class="adm-actions">
        <button type="button" class="btn btn-primary btn-small" data-act="save">Save</button>
        ${isMember
          ? `<button type="button" class="btn btn-quiet btn-small" data-act="promote" ${coCount >= MAX_CO_ADMINS ? "disabled" : ""}>Make Co-Admin</button>`
          : `<button type="button" class="btn btn-quiet btn-small" data-act="demote">Remove Co-Admin role</button>`}
        <button type="button" class="btn btn-quiet btn-small tour-clear" data-act="delete">Delete</button>
      </div>

      ${isMember ? `<div class="adm-tours">${toursCheckboxes(user.tours)}</div>` : ""}
    </div>
  `;
}

async function renderAdmin() {
  const root = $("adminRoot");
  if (!root || !isAdminRole()) return;

  loadSlotRegistry();

  const users = await AuthBackend.listUsers();
  const main = users.find(user => user.role === ROLE_MAIN);
  const coAdmins = users.filter(user => user.role === ROLE_CO).map(user => ({ ...user, _coCount: 0 }));
  const members = users.filter(user => user.role === ROLE_MEMBER).map(user => ({ ...user, _coCount: coAdmins.length }));

  /* ----- co-admin: read-only overview ----- */
  if (!isMain()) {
    const line = user => `
      <div class="adm-line">
        <strong>${escapeHtml(user.id)}</strong>
        <span class="tour-chip">${roleLabel(user.role)}</span>
        <span class="muted small">${user.role === ROLE_MEMBER
          ? (user.tours.length ? user.tours.map(n => `T${n}`).join(", ") : "no tournament yet")
          : "all tournaments"}</span>
      </div>
    `;

    root.innerHTML = `
      <article class="panel adm-panel">
        <div class="panel-title"><span class="title-dot gold"></span><h2>Accounts (read only)</h2></div>
        <p class="muted small">
          You are a Co-Admin. You can open every tournament. Only the Main Admin can create, remove or
          change accounts, passwords and tournament access.
        </p>
        <div class="adm-lines">${[main, ...coAdmins, ...members].filter(Boolean).map(line).join("")}</div>
      </article>
    `;
    return;
  }

  /* ----- main admin: full panel ----- */
  let resetRows = "";

  for (let n = 1; n <= SLOT_COUNT; n++) {
    const summary = slotSummary(n);

    resetRows += `
      <div class="adm-line">
        <strong>Tournament ${n}</strong>
        <span>${escapeHtml(tournamentName(n))}</span>
        <span class="muted small">${summary ? `Normal ${summary.normal}/8 · Rush ${summary.rush}/10 matches` : "empty"}</span>
        <button type="button" class="btn btn-quiet btn-small tour-clear" data-reset="${n}" ${summary ? "" : "disabled"}>Reset this tournament</button>
      </div>
    `;
  }

  root.innerHTML = `
    <article class="panel adm-panel">
      <div class="panel-title"><span class="title-dot green"></span><h2>My Account (Main Admin)</h2></div>

      <div class="adm-grid">
        <label class="field-label">My ID
          <input id="admNewId" value="${escapeHtml(main.id)}" autocomplete="off">
        </label>
        <label class="field-label">Current password
          <input id="admCurPass" type="password" autocomplete="current-password">
        </label>
        <label class="field-label">New password (leave empty to keep)
          <input id="admNewPass" type="password" autocomplete="new-password">
        </label>
        <label class="field-label">Confirm new password
          <input id="admNewPass2" type="password" autocomplete="new-password">
        </label>
      </div>

      <div class="upload-row">
        <button type="button" class="btn btn-primary" id="admSaveMain">Save my account</button>
      </div>
    </article>

    <article class="panel adm-panel">
      <div class="panel-title"><span class="title-dot gold"></span><h2>Co-Admins (${coAdmins.length}/${MAX_CO_ADMINS})</h2></div>
      <p class="muted small">Only you can make or remove Co-Admins. They can open every tournament and see this panel (read only).</p>

      <div class="adm-rows">${coAdmins.map(userRowHtml).join("") || `<p class="muted small">No Co-Admin yet.</p>`}</div>

      ${coAdmins.length < MAX_CO_ADMINS ? `
        <div class="adm-add" id="addCoBox">
          <strong>Add a Co-Admin</strong>
          <input class="adm-input" id="newCoId" placeholder="ID" autocomplete="off">
          <div class="adm-pass">
            <input class="adm-input" id="newCoPass" type="password" placeholder="Password" autocomplete="new-password">
            <button type="button" class="btn btn-quiet btn-small" data-act="show-new" data-target="newCoPass">👁</button>
            <button type="button" class="btn btn-quiet btn-small" data-act="gen-new" data-target="newCoPass">🎲</button>
          </div>
          <button type="button" class="btn btn-primary btn-small" data-act="add-co">Add Co-Admin</button>
        </div>
      ` : ""}
    </article>

    <article class="panel adm-panel">
      <div class="panel-title"><span class="title-dot purple"></span><h2>Members (${members.length})</h2></div>
      <p class="muted small">A member can open only the tournaments you tick. The other tournaments are shown to them as locked. Members never see this Admin Panel.</p>

      <div class="adm-rows">${members.map(userRowHtml).join("") || `<p class="muted small">No member yet.</p>`}</div>

      <div class="adm-add adm-add-member" id="addMemberBox">
        <strong>Add a Member</strong>
        <input class="adm-input" id="newMemId" placeholder="ID" autocomplete="off">
        <div class="adm-pass">
          <input class="adm-input" id="newMemPass" type="password" placeholder="Password" autocomplete="new-password">
          <button type="button" class="btn btn-quiet btn-small" data-act="show-new" data-target="newMemPass">👁</button>
          <button type="button" class="btn btn-quiet btn-small" data-act="gen-new" data-target="newMemPass">🎲</button>
        </div>
        <button type="button" class="btn btn-primary btn-small" data-act="add-member">Add Member</button>
        <div class="adm-tours">${toursCheckboxes([])}</div>
      </div>
    </article>

    <article class="panel adm-panel">
      <div class="panel-title"><span class="title-dot gold"></span><h2>Reset Tournaments</h2></div>
      <p class="muted small">Resetting one tournament never changes the others. Names and logos stay.</p>
      <div class="adm-lines">${resetRows}</div>

      <div class="upload-row">
        <button type="button" class="btn btn-quiet tour-clear" id="admResetAll">🗑 Reset ALL tournaments at once</button>
      </div>
    </article>

    <article class="panel adm-panel">
      <div class="panel-title"><span class="title-dot gold"></span><h2>Export / Import Accounts</h2></div>
      <p class="muted small">
        Accounts are saved in this browser for now (they move to the Google Sheet later).
        The file holds scrambled passwords, keep it private. Importing replaces all accounts and logs you out.
      </p>

      <div class="upload-row">
        <button type="button" class="btn btn-quiet" id="admExport">⇩ Export accounts</button>
        <label class="btn btn-quiet file-label">⇧ Import accounts
          <input type="file" id="admImport" accept="application/json,.json">
        </label>
      </div>
    </article>
  `;
}

function bindAccessEvents() {
  /* ---- login form ---- */
  $("loginForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const values = Object.fromEntries(new FormData($("loginForm")).entries());
    const error = await submitLogin(values);

    if (error) {
      $("loginError").textContent = error;
      const password = $("loginFields").querySelector("[name='password']");
      if (password) password.value = "";
    }
  });

  /* ---- confirmation pop-up ---- */
  $("authForm")?.addEventListener("submit", event => {
    event.preventDefault();
    if (!authModal) return;

    const values = Object.fromEntries(new FormData($("authForm")).entries());
    const error = authModal.onSubmit(values);

    if (error) $("authError").textContent = error;
  });

  $("authCancel")?.addEventListener("click", closeAuthModal);

  $("authOverlay")?.addEventListener("mousedown", event => {
    if (event.target === $("authOverlay")) closeAuthModal();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && authModal) closeAuthModal();
  });

  /* ---- header ---- */
  $("logoutTopBtn")?.addEventListener("click", () => logout("Logged out."));
  $("adminBackBtn")?.addEventListener("click", showTournaments);
  $("adminLogoutBtn")?.addEventListener("click", () => logout("Logged out."));

  $("pickerAdminBar")?.addEventListener("click", event => {
    if (event.target.closest("[data-admin-act='panel']")) showAdmin();
  });

  /* ---- Admin Panel ---- */
  const root = $("adminRoot");
  if (!root) return;

  const actor = () => sessionUser;
  const done = async (result, okMessage) => {
    if (!result.ok) {
      showToast(result.error);
      return false;
    }

    showToast(okMessage);
    await renderAdmin();
    return true;
  };

  root.addEventListener("click", async event => {
    const el = event.target.closest("button");
    if (!el || !isMain()) return;

    const act = el.dataset.act;
    const row = el.closest("[data-user]");
    const userId = row?.dataset.user;

    if (act === "show" || act === "gen") {
      const input = row.querySelector("[data-u-pass]");
      if (act === "gen") input.value = randomPassword();
      input.type = act === "gen" ? "text" : (input.type === "password" ? "text" : "password");
      return;
    }

    if (act === "show-new" || act === "gen-new") {
      const input = $(el.dataset.target);
      if (act === "gen-new") input.value = randomPassword();
      input.type = act === "gen-new" ? "text" : (input.type === "password" ? "text" : "password");
      return;
    }

    if (act === "save") {
      const patch = {
        newId: row.querySelector("[data-u-id]").value,
        password: row.querySelector("[data-u-pass]").value
      };

      if (row.classList.contains("is-member")) {
        patch.tours = Array.from(row.querySelectorAll("[data-tour]:checked")).map(box => Number(box.dataset.tour));
      }

      await done(await AuthBackend.updateUser(actor(), userId, patch), `${userId} saved.`);
      return;
    }

    if (act === "promote") {
      await done(await AuthBackend.updateUser(actor(), userId, { role: ROLE_CO }), `${userId} is now a Co-Admin.`);
      return;
    }

    if (act === "demote") {
      if (!confirm(`Remove the Co-Admin role of ${userId}?\n\nThe account becomes a Member with no tournament. You can give tournaments afterwards.`)) return;

      await done(await AuthBackend.updateUser(actor(), userId, { role: ROLE_MEMBER, tours: [] }), `${userId} is a Member now.`);
      return;
    }

    if (act === "delete") {
      if (!confirm(`Delete the account ${userId}?\n\nThe tournaments are not changed.`)) return;

      await done(await AuthBackend.deleteUser(actor(), userId), `${userId} deleted.`);
      return;
    }

    if (act === "add-co") {
      const result = await AuthBackend.createUser(actor(), {
        id: $("newCoId").value,
        password: $("newCoPass").value,
        role: ROLE_CO
      });

      await done(result, "Co-Admin added.");
      return;
    }

    if (act === "add-member") {
      const box = $("addMemberBox");
      const result = await AuthBackend.createUser(actor(), {
        id: $("newMemId").value,
        password: $("newMemPass").value,
        role: ROLE_MEMBER,
        tours: Array.from(box.querySelectorAll("[data-tour]:checked")).map(b => Number(b.dataset.tour))
      });

      await done(result, "Member added.");
      return;
    }

    if (el.dataset.reset) {
      clearTournamentData(Number(el.dataset.reset));
      renderAdmin();
      return;
    }

    if (el.id === "admResetAll") {
      resetAllTournaments();
      return;
    }

    if (el.id === "admSaveMain") {
      const next = $("admNewPass").value;

      if (next !== $("admNewPass2").value) return showToast("The two new passwords are not the same.");

      const result = await AuthBackend.updateUser(actor(), sessionUser.id, {
        newId: $("admNewId").value,
        password: next,
        currentPassword: $("admCurPass").value
      });

      if (!result.ok) return showToast(result.error);

      startSession(result.user);   // keep me logged in with the new details
      showToast("Your account was saved.");
      renderAdmin();
      return;
    }

    if (el.id === "admExport") {
      const result = await AuthBackend.exportData(actor());
      if (!result.ok) return showToast(result.error);

      downloadBlob(
        new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" }),
        "ff-tournament-accounts.json"
      );
    }
  });

  root.addEventListener("change", event => {
    if (event.target.id !== "admImport" || !isMain()) return;

    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();

    reader.onload = async () => {
      let data = null;

      try {
        data = JSON.parse(reader.result);
      } catch (error) {
        return showToast("This is not a valid accounts file.");
      }

      if (!confirm("Replace ALL accounts with the ones in this file?\n\nYou will be logged out.")) return;

      const result = await AuthBackend.importData(actor(), data);

      if (!result.ok) return showToast(result.error);

      logout("Accounts imported. Please login again.");
    };

    reader.readAsText(file);
  });

  /* other tab changed an account */
  window.addEventListener("storage", event => {
    if (event.key === AuthBackend.KEY) revalidateSession();
  });
}

/* =====================================
   TOURNAMENTS (5 slots): data, picker screen and switching
===================================== */

let slotMeta = {};      // { "1": { name, logo } }
let slotTimes = {};     // { "1": ms }
const openSlotEditors = new Set();

function defaultSlotName(n) {
  return `Tournament ${n}`;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function loadSlotRegistry() {
  slotMeta = readJson(META_KEY, {}) || {};
  slotTimes = readJson(TS_KEY, {}) || {};

  // old single-tournament save becomes Tournament 1 (old key is left untouched)
  try {
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);

    if (legacy && !localStorage.getItem(slotKey(1))) {
      localStorage.setItem(slotKey(1), legacy);
      slotTimes["1"] = slotTimes["1"] || Date.now();
      saveSlotTimes();
    }
  } catch (error) {
    console.warn("Could not migrate the old save:", error);
  }
}

function saveSlotMeta() {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(slotMeta));
  } catch (error) {
    console.error("Could not save tournament names/logos:", error);
    alert("Browser storage is full. Please use a smaller logo or clear some data.");
  }
}

function saveSlotTimes() {
  try {
    localStorage.setItem(TS_KEY, JSON.stringify(slotTimes));
  } catch (error) {
    // not important
  }
}

function touchSlotTimestamp(n) {
  slotTimes[String(n)] = Date.now();
  saveSlotTimes();
}

function tournamentName(n) {
  const name = String(slotMeta[String(n)]?.name || "").trim();
  return name || defaultSlotName(n);
}

function tournamentLabel(n) {
  return `Tournament ${n} (${tournamentName(n)})`;
}

function slotSummary(n) {
  let raw = null;

  try {
    raw = localStorage.getItem(slotKey(n));
  } catch (error) {
    return null;
  }

  if (!raw) return null;

  try {
    const data = JSON.parse(raw);
    const count = list =>
      Array.isArray(list)
        ? list.filter(match => Array.isArray(match) && matchHasData(match)).length
        : 0;

    return { normal: count(data.matches), rush: count(data.rushMatches) };
  } catch (error) {
    return { normal: 0, rush: 0 };
  }
}

function formatSavedTime(ms) {
  if (!ms) return "";

  return new Date(ms).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit"
  });
}

/* a tournament the person has no permission for: visible, but locked */
function lockedCardHtml(n, meta) {
  return `
    <article class="panel tour-slot is-locked" data-slot="${n}">
      <div class="tour-slot-top">
        <div class="tour-slot-logo">${meta.logo ? imageMarkup(meta.logo) : "🏆"}</div>
        <div class="tour-slot-id">
          <span class="tour-slot-no">TOURNAMENT ${n}</span>
          <h3 class="tour-slot-name">${escapeHtml(tournamentName(n))}</h3>
        </div>
      </div>

      <div class="tour-slot-status">
        <span class="tour-chip tour-chip-lock">🔒 Locked • no permission</span>
      </div>

      <div class="tour-slot-saved">Ask the Main Admin to unlock this tournament for you.</div>

      <div class="tour-slot-actions">
        <button type="button" class="btn btn-quiet" disabled>🔒 Locked</button>
      </div>
    </article>
  `;
}

function renderTournaments() {
  const wrap = $("tourSlots");
  if (!wrap) return;

  loadSlotRegistry();
  renderPickerAdminBar();

  const canEdit = isAdminRole();   // rename / logo: Main Admin + Co-Admins
  const canReset = isMain();       // reset data: Main Admin only
  let html = "";
  let openCount = 0;

  for (let n = 1; n <= SLOT_COUNT; n++) {
    const lockChip = "";
    const meta = slotMeta[String(n)] || {};

    // all 5 tournaments are shown; the ones without permission are locked
    if (!canOpenTournament(n)) {
      html += lockedCardHtml(n, meta);
      continue;
    }

    openCount++;
    const summary = slotSummary(n);
    const saved = slotTimes[String(n)];
    const isLast = n === currentSlot;
    const editorOpen = openSlotEditors.has(n);

    const status = !summary
      ? `<span class="tour-chip tour-chip-empty">Empty • not started</span>`
      : `<span class="tour-chip">Normal Tour: ${summary.normal}/8 matches</span>
         <span class="tour-chip">Champion Rush: ${summary.rush}/10 matches</span>`;

    html += `
      <article class="panel tour-slot ${isLast ? "is-last" : ""}" data-slot="${n}">
        <div class="tour-slot-top">
          <div class="tour-slot-logo">${meta.logo ? imageMarkup(meta.logo) : "🏆"}</div>
          <div class="tour-slot-id">
            <span class="tour-slot-no">TOURNAMENT ${n}${isLast ? " • LAST OPENED" : ""}</span>
            <h3 class="tour-slot-name">${escapeHtml(tournamentName(n))}</h3>
          </div>
        </div>

        <div class="tour-slot-status">${status}${lockChip}</div>

        <div class="tour-slot-saved">
          ${summary && saved ? `Last saved: ${escapeHtml(formatSavedTime(saved))}` : "No saved data yet"}
        </div>

        <div class="tour-slot-actions">
          <button type="button" class="btn btn-primary" data-slot-open="${n}">Open →</button>
          ${canEdit ? `<button type="button" class="btn btn-quiet" data-slot-edit="${n}">✏️ Name &amp; Logo</button>` : ""}
          ${canReset ? `<button type="button" class="btn btn-quiet tour-clear" data-slot-clear="${n}" ${summary ? "" : "disabled"}>🗑 Reset data</button>` : ""}
        </div>

        ${canEdit ? `
        <div class="tour-slot-editor" ${editorOpen ? "" : "hidden"}>
          <label class="field-label">
            Tournament name
            <input maxlength="40" value="${escapeHtml(meta.name || "")}" placeholder="${escapeHtml(defaultSlotName(n))}" data-slot-name="${n}">
          </label>

          <div class="upload-row">
            <label class="btn btn-gold file-label">
              Upload Logo
              <input type="file" accept="image/*" data-slot-logo="${n}">
            </label>
            <button type="button" class="btn btn-quiet" data-slot-logo-clear="${n}">Remove Logo</button>
            <button type="button" class="btn btn-quiet" data-slot-edit="${n}">Done</button>
          </div>
        </div>
        ` : ""}
      </article>
    `;
  }

  if (!isAdminRole() && !openCount) {
    html = `<div class="tour-lock-note">🔒 No tournament is unlocked for you yet. Please ask the Main Admin.</div>` + html;
  }

  wrap.innerHTML = html;
}

function updateTourLabel() {
  const label = $("curTourLabel");
  const banner = $("homeTourBanner");

  renderUserChip();

  if (!currentSlot) {
    if (label) label.textContent = "";
    if (banner) banner.innerHTML = "";
    return;
  }

  const logo = slotMeta[String(currentSlot)]?.logo;

  if (label) {
    label.textContent = `🏆 T${currentSlot} · ${tournamentName(currentSlot)}`;
    label.title = "Current tournament";
  }

  if (banner) {
    banner.innerHTML = `
      <span class="home-tour-logo">${logo ? imageMarkup(logo) : "🏆"}</span>
      <span class="home-tour-text">
        <small>TOURNAMENT ${currentSlot}</small>
        <strong>${escapeHtml(tournamentName(currentSlot))}</strong>
      </span>
      <button type="button" class="btn btn-quiet btn-small" id="homeSwitchTourBtn">Switch tournament</button>
    `;

    $("homeSwitchTourBtn")?.addEventListener("click", showTournaments);
  }
}

function showTournaments() {
  // keep the tournament that was open safe before leaving it
  if (currentSlot && saveTimer) save();

  renderTournaments();
  setView("tournaments");
  playEnter($("tournamentsView"));
}

function openTournament(n) {
  if (!canOpenTournament(n)) {
    showToast("You do not have access to this tournament.");
    return;
  }

  if (currentSlot && saveTimer) save();

  currentSlot = n;

  try {
    localStorage.setItem(ACTIVE_KEY, String(n));
  } catch (error) {
    // not important
  }

  load();

  currentMatch = 0;
  currentRushMatch = 0;
  activeHomeTab = "normal";

  loadSlotRegistry();
  updateTourLabel();
  renderAll();
  setView("home");
  playEnter($("homeView"));
}

function clearTournamentData(n) {
  const ok = confirm(
    `Clear all data of ${tournamentLabel(n)}?\n\n` +
    "Scores, teams, logos, photos and branding of this tournament will be deleted.\n" +
    "The tournament name and logo stay. Other tournaments are not touched.\n\n" +
    "Tip: open it and click Backup first if you may need this data later."
  );

  if (!ok) return;

  try {
    localStorage.removeItem(slotKey(n));
  } catch (error) {
    console.error(error);
  }

  delete slotTimes[String(n)];
  saveSlotTimes();

  if (n === currentSlot) {
    clearTimeout(saveTimer);
    saveTimer = null;
    state = defaultState();
    renderAll();
  }

  renderTournaments();
}

function bindTournamentEvents() {
  $("tournamentsTopBtn")?.addEventListener("click", showTournaments);
  $("curTourLabel")?.addEventListener("click", showTournaments);

  const wrap = $("tourSlots");
  if (!wrap) return;

  wrap.addEventListener("click", event => {
    const open = event.target.closest("[data-slot-open]");
    const edit = event.target.closest("[data-slot-edit]");
    const clear = event.target.closest("[data-slot-clear]");
    const logoClear = event.target.closest("[data-slot-logo-clear]");

    if (event.target.closest(".tour-slot.is-locked")) {
      showToast("🔒 This tournament is locked. You do not have permission.");
      return;
    }

    if (!isAdminRole() && (edit || logoClear)) return;
    if (clear && !isMain()) return;

    if (open) {
      openTournament(Number(open.dataset.slotOpen));
      return;
    }

    if (edit) {
      const n = Number(edit.dataset.slotEdit);

      if (openSlotEditors.has(n)) {
        openSlotEditors.delete(n);
      } else {
        openSlotEditors.add(n);
      }

      renderTournaments();
      return;
    }

    if (clear && !clear.disabled) {
      clearTournamentData(Number(clear.dataset.slotClear));
      return;
    }

    if (logoClear) {
      const n = String(logoClear.dataset.slotLogoClear);

      slotMeta[n] = { ...(slotMeta[n] || {}), logo: "" };
      saveSlotMeta();
      renderTournaments();
      updateTourLabel();
    }
  });

  // name: update meta + the card title without re-rendering (keeps typing focus)
  wrap.addEventListener("input", event => {
    const input = event.target.closest("[data-slot-name]");
    if (!input || !isAdminRole()) return;

    const n = String(input.dataset.slotName);

    slotMeta[n] = { ...(slotMeta[n] || {}), name: input.value };
    saveSlotMeta();

    const title = input.closest(".tour-slot")?.querySelector(".tour-slot-name");
    if (title) title.textContent = tournamentName(Number(n));

    updateTourLabel();
  });

  wrap.addEventListener("change", event => {
    const input = event.target.closest("[data-slot-logo]");
    if (!input || !isAdminRole()) return;

    const n = String(input.dataset.slotLogo);
    const file = input.files[0];
    input.value = "";

    fileToData(file, src => {
      slotMeta[n] = { ...(slotMeta[n] || {}), logo: src };
      saveSlotMeta();
      renderTournaments();
      updateTourLabel();
    }, 240);
  });
}

/* =====================================
   START APPLICATION
===================================== */

function getStartSlot() {
  const fromUrl = Number(new URLSearchParams(window.location.search).get("t"));

  if (Number.isInteger(fromUrl) && fromUrl >= 1 && fromUrl <= SLOT_COUNT) {
    return fromUrl;
  }

  // old live-stream links (#live-...) without ?t=  ->  last opened tournament
  if (window.location.hash && LIVE_HASH_MAP[window.location.hash]) {
    const last = Number(readJson(ACTIVE_KEY, 1));
    return last >= 1 && last <= SLOT_COUNT ? last : 1;
  }

  return null;
}

/* If index.html / style.css are older than app.js, the login page, Admin Panel and locks
   would silently be missing. Show a clear message instead. */
function filesMismatchMessage() {
  const required = ["loginView", "tournamentsView", "adminView", "tourSlots", "userChip", "authOverlay", "loginForm"];
  const missing = required.filter(id => !document.getElementById(id));
  const htmlVersion = document.documentElement.getAttribute("data-app-version");

  if (!missing.length && htmlVersion === APP_VERSION) return null;

  return missing.length
    ? `index.html is OLD (missing: ${missing.join(", ")}).`
    : `index.html version (${htmlVersion || "none"}) is different from app.js version (${APP_VERSION}).`;
}

function showFilesMismatch(reason) {
  const box = document.createElement("div");

  box.style.cssText =
    "position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:20px;" +
    "background:rgba(24,10,50,.92);font-family:Inter,Arial,sans-serif;";

  box.innerHTML = `
    <div style="max-width:520px;padding:24px 26px;border-radius:16px;background:#fffdf7;color:#351b59;line-height:1.55;">
      <h2 style="margin:0 0 8px;font-size:22px;">⚠️ Files do not match</h2>
      <p style="margin:0 0 10px;font-size:14px;">${reason}</p>
      <p style="margin:0 0 10px;font-size:14px;">
        Please replace <b>all 3 files together</b> with the latest ones:
        <b>index.html</b>, <b>app.js</b> and <b>style.css</b> (also keep <b>logo.png</b> beside them).
        Then press <b>Ctrl + F5</b> to reload without cache.
      </p>
      <p style="margin:0;font-size:13px;color:#6a4700;background:#fff6dd;padding:10px 12px;border-radius:10px;">
        Bangla: 3 ta file (index.html, app.js, style.css) <b>ekshathe</b> replace korun, tarpor <b>Ctrl + F5</b> chapun.
        Tahole Login page, Admin Panel ar Lock ashbe.
      </p>
    </div>
  `;

  document.body.appendChild(box);
}

(async function startApp() {
  const mismatch = filesMismatchMessage();

  if (mismatch) {
    console.error("Files mismatch:", mismatch);
    showFilesMismatch(mismatch);
    return;
  }

  loadSlotRegistry();
  await AuthBackend.init();

  const requestedSlot = getStartSlot();
  const isLiveLink = Boolean(window.location.hash && LIVE_HASH_MAP[window.location.hash]);

  bindEvents();
  bindTournamentEvents();
  bindAccessEvents();

  // Live overlay links only DISPLAY a poster (OBS / stream), so they open without a login.
  if (isLiveLink && requestedSlot) {
    currentSlot = requestedSlot;
    load();
    updateTourLabel();
    renderAll();
    setView("home");
    applyLiveHashMode();
    playEnter($("homeView"));
    return;
  }

  // everything else starts at the login page
  pendingSlot = requestedSlot;
  renderAll();

  const user = await AuthBackend.restore(readSessionToken());

  if (user) {
    finishLogin(user);
  } else {
    showLogin();
  }
})();
