// Real World Terminal · Garden: freeze dates from NOAA NCEI's 1991-2020 U.S. Climate Normals, one main station per state
// (+ DC), so a gardener can start from a real nearby record instead of a guess. GENERATED from the NCEI Access Data Service
// (dataset normals-annualseasonal-1991-2020) on 2026-12-24; the raw reply is kept in tests/reference/ncei_freeze_normals_2026-12-24.json
// and tests/rwt-garden-sources.test.mjs checks every row against it. Names are NCEI's, title-cased; Billings and Boston drop
// the airport's person name. NOAA data: US Government work, public domain in the US.
// The dates are for 32 °F (a freeze). Frost can form on plants a few degrees above that, so tender crops need margin.
// Left out because NCEI gives no ordinary spring/fall pair (freezes in fewer than half of years, or none):
// USW00023183 PHOENIX SKY HARBOR INTL AP, AZ US; USW00012815 ORLANDO INTL AP, FL US; USW00022521 HONOLULU INTL AP, HI US.

export const FROST_SOURCE = {
  title: "NOAA NCEI U.S. Climate Normals 1991-2020 (annual/seasonal): 32 °F freeze probability dates",
  url: "https://www.ncei.noaa.gov/products/land-based-station/us-climate-normals",
  retrieved: "2026-12-24",
};

// [GHCN-Daily station id, NCEI station name, state, last spring 32 °F (50 %), first fall 32 °F (50 %),
//  last spring (10 %: a later freeze about 1 year in 10), first fall (10 %: an earlier freeze about 1 year in 10), median season days]
const ROWS = [
  ["USW00026451", "Anchorage Intl Ap", "AK", "05-05", "10-01", "05-15", "09-18", 147],
  ["USW00013876", "Birmingham Ap", "AL", "03-21", "11-11", "04-08", "10-30", 236],
  ["USW00013963", "Little Rock Ap Adams Fld", "AR", "03-21", "11-10", "04-06", "10-29", 234],
  ["USW00023232", "Sacramento Executive Ap", "CA", "02-02", "12-02", "03-05", "11-16", 301],
  ["USW00023062", "Denver-Stapleton", "CO", "05-04", "10-08", "05-16", "09-25", 156],
  ["USW00014740", "Hartford Bradley Intl Ap", "CT", "04-21", "10-16", "05-06", "10-03", 177],
  ["USW00013781", "Wilmington New Castle Co Ap", "DE", "04-07", "11-01", "04-21", "10-19", 209],
  ["USW00013874", "Atlanta Hartsfield Intl Ap", "GA", "03-15", "11-20", "04-04", "11-04", 252],
  ["USW00014933", "Des Moines Intl Ap", "IA", "04-18", "10-20", "05-02", "10-04", 184],
  ["USW00024131", "Boise Air Terminal", "ID", "04-24", "10-21", "05-09", "10-05", 179],
  ["USW00094846", "Chicago Ohare Intl Ap", "IL", "04-16", "10-28", "05-01", "10-15", 193],
  ["USW00093819", "Indianapolis", "IN", "04-15", "10-26", "05-02", "10-13", 193],
  ["USW00003928", "Wichita", "KS", "04-11", "10-29", "04-26", "10-15", 199],
  ["USW00093821", "Louisville Intl Ap", "KY", "03-31", "11-07", "04-16", "10-28", 222],
  ["USW00013957", "Shreveport", "LA", "03-09", "11-18", "03-29", "11-02", 255],
  ["USW00014739", "Boston Intl Ap", "MA", "04-04", "11-09", "04-17", "10-29", 218],
  ["USW00093721", "Baltimore Wash Intl Ap", "MD", "04-10", "10-31", "04-25", "10-17", 204],
  ["USW00014764", "Portland Intl Jetport", "ME", "04-26", "10-15", "05-07", "10-02", 170],
  ["USW00094847", "Detroit Metro Ap", "MI", "04-20", "10-27", "05-08", "10-14", 188],
  ["USW00014922", "Minneapolis/St Paul Ap", "MN", "04-23", "10-18", "05-07", "10-01", 176],
  ["USW00013994", "St Louis Lambert Intl Ap", "MO", "04-02", "11-04", "04-17", "10-23", 215],
  ["USW00003940", "Jackson Intl Ap", "MS", "03-14", "11-14", "04-02", "10-31", 245],
  ["USW00024033", "Billings Intl Ap", "MT", "05-04", "10-07", "05-18", "09-26", 156],
  ["USW00013722", "Raleigh Durham Intl Ap", "NC", "03-31", "11-04", "04-16", "10-23", 219],
  ["USW00024011", "Bismarck", "ND", "05-14", "09-27", "05-27", "09-15", 136],
  ["USW00014942", "Omaha Eppley Airfield", "NE", "04-18", "10-21", "04-30", "10-06", 185],
  ["USW00014745", "Concord Muni Ap", "NH", "05-08", "10-03", "05-22", "09-21", 146],
  ["USW00014734", "Newark Intl Ap", "NJ", "04-02", "11-10", "04-15", "10-28", 222],
  ["USW00023050", "Albuquerque Intl Ap", "NM", "04-06", "11-03", "04-23", "10-21", 208],
  ["USW00023185", "Reno Tahoe Intl Ap", "NV", "04-20", "10-23", "05-05", "10-11", 184],
  ["USW00014735", "Albany Ap", "NY", "04-27", "10-15", "05-11", "10-03", 169],
  ["USW00014821", "Columbus Port Columbus Intl Ap", "OH", "04-18", "10-27", "05-05", "10-14", 191],
  ["USW00013967", "Oklahoma City Will Rogers Ap", "OK", "04-04", "11-02", "04-20", "10-21", 213],
  ["USW00024229", "Portland Intl Ap", "OR", "03-13", "11-19", "04-01", "10-29", 247],
  ["USW00094823", "Pittsburgh Intl Ap", "PA", "04-23", "10-23", "05-12", "10-09", 181],
  ["USW00014765", "Providence T F Green Ap", "RI", "04-11", "10-30", "04-23", "10-16", 199],
  ["USW00013883", "Columbia", "SC", "03-25", "11-07", "04-10", "10-26", 229],
  ["USW00014944", "Sioux Falls", "SD", "05-01", "10-06", "05-14", "09-23", 157],
  ["USW00013897", "Nashville Intl Ap", "TN", "03-31", "11-03", "04-16", "10-22", 217],
  ["USW00003927", "Dallas Ft Worth Ap", "TX", "03-08", "11-24", "03-26", "11-06", 262],
  ["USW00024127", "Salt Lake City Intl Ap", "UT", "04-08", "10-31", "04-30", "10-17", 204],
  ["USW00013740", "Richmond Intl Ap", "VA", "04-03", "11-04", "04-18", "10-23", 215],
  ["USW00013743", "Washington Reagan Ap", "VA", "03-24", "11-18", "04-06", "11-05", 241],
  ["USW00014742", "Burlington Intl Ap", "VT", "04-29", "10-15", "05-11", "10-02", 169],
  ["USW00024233", "Seattle Tacoma Intl Ap", "WA", "03-02", "11-23", "03-23", "11-06", 266],
  ["USW00014837", "Madison Dane Rgnl Ap", "WI", "05-01", "10-10", "05-16", "09-26", 160],
  ["USW00013866", "Charleston Yeager Ap", "WV", "04-16", "10-26", "05-05", "10-13", 192],
  ["USW00024018", "Cheyenne", "WY", "05-12", "10-01", "05-26", "09-18", 141],
];
export const FROST_STATIONS = ROWS.map(([id, name, state, last50, first50, last10, first10, seasonDays]) => ({ id, name, state, last50, first50, last10, first10, seasonDays }));

/** A station's median (50 %) dates placed in `year`, ready for setFrost(). */
export function stationFrost(id, year) {
  const s = FROST_STATIONS.find((x) => x.id === id);
  if (!s) return null;
  return { lastFrost: `${year}-${s.last50}`, firstFrost: `${year}-${s.first50}` };
}
/** "Apr 30 (1 year in 10: May 13)"-style words for a station's spring and fall dates. */
export function stationLabel(s) {
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const f = (md) => `${M[Number(md.slice(0, 2)) - 1]} ${Number(md.slice(3))}`;
  return `${s.state} · ${s.name}: last freeze ${f(s.last50)}, first ${f(s.first50)}`;
}
