// @ts-nocheck
const BRAND_PRESETS = {
  // international
  india: ['#1c5bd6', '#ff9933', '#0b2a6f', 'royal blue', 'saffron', 'International'], australia: ['#ffcd00', '#00843d', '#0b5d2a', 'canary yellow', 'green', 'International'],
  england: ['#0b2a5b', '#d7263d', '#4fa3e0', 'navy blue', 'red', 'International'], pakistan: ['#01411c', '#7bc47f', '#ffffff', 'dark green', 'light green', 'International'],
  'south africa': ['#007749', '#ffb612', '#0b3d2e', 'green', 'gold', 'International'], 'new zealand': ['#111111', '#9aa0a6', '#1fb5a6', 'black', 'silver grey', 'International'],
  'sri lanka': ['#1a3e8c', '#ffbe29', '#0b1f4d', 'dark blue', 'yellow', 'International'], bangladesh: ['#006a4e', '#f42a41', '#0b3d2e', 'bottle green', 'red', 'International'],
  afghanistan: ['#1f4fa8', '#d32f2f', '#007a36', 'blue', 'red', 'International'], ireland: ['#169b62', '#0b5d3b', '#ff883e', 'green', 'dark green', 'International'],
  'west indies': ['#7a1631', '#f2b928', '#3b0a18', 'maroon', 'gold', 'International'], zimbabwe: ['#d40000', '#fcd116', '#319400', 'red', 'yellow', 'International'],
  uae: ['#00732f', '#ff0000', '#000000', 'green', 'red', 'International'], 'united arab emirates': ['#00732f', '#ff0000', '#000000', 'green', 'red', 'International'],
  nepal: ['#003893', '#dc143c', '#ffffff', 'blue', 'crimson', 'International'], namibia: ['#003580', '#d21034', '#009a44', 'blue', 'red', 'International'],
  netherlands: ['#ff6a00', '#21468b', '#ffffff', 'orange', 'blue', 'International'], scotland: ['#4b2a7b', '#1c3f94', '#ffffff', 'purple', 'navy', 'International'],
  usa: ['#0a3161', '#b31942', '#ffffff', 'navy blue', 'red', 'International'], canada: ['#d80621', '#ffffff', '#111111', 'red', 'white', 'International'], oman: ['#db161b', '#008000', '#ffffff', 'red', 'green', 'International'],
  // IPL
  'chennai super kings': ['#fdb913', '#0081e9', '#f26522', 'yellow', 'blue', 'IPL'], 'mumbai indians': ['#004ba0', '#d1ab3e', '#00a1e4', 'blue', 'gold', 'IPL'],
  'royal challengers bangalore': ['#d71920', '#111111', '#c9a34a', 'red', 'black', 'IPL'], 'royal challengers bengaluru': ['#d71920', '#111111', '#c9a34a', 'red', 'black', 'IPL'],
  'kolkata knight riders': ['#3a225d', '#b3a123', '#5b3a8e', 'purple', 'gold', 'IPL'], 'sunrisers hyderabad': ['#ff822a', '#111111', '#e04b00', 'orange', 'black', 'IPL'],
  'rajasthan royals': ['#ea1a85', '#254aa5', '#f6a1c9', 'pink', 'blue', 'IPL'], 'delhi capitals': ['#17479e', '#ef1b23', '#0b2a6f', 'blue', 'red', 'IPL'],
  'punjab kings': ['#ed1b24', '#a7a9ac', '#8a0f14', 'red', 'silver', 'IPL'], 'gujarat titans': ['#1b2133', '#b09a5c', '#3c4a6b', 'navy', 'gold', 'IPL'],
  'lucknow super giants': ['#0a4595', '#f15a29', '#5bc2e7', 'blue', 'orange', 'IPL'], 'kochi tuskers kerala': ['#f15a24', '#6a1b9a', '#ffb000', 'orange', 'purple', 'IPL'],
  'rising pune supergiant': ['#3b2f8f', '#e94e9b', '#1c1a4d', 'indigo', 'pink', 'IPL'], 'deccan chargers': ['#1c3f94', '#c0c0c0', '#f2b928', 'blue', 'silver', 'IPL'],
  // The Hundred
  'southern brave': ['#0b8a4a', '#0b2a5b', '#7fdc9f', 'green', 'navy', 'The Hundred'], 'welsh fire': ['#d1202f', '#111111', '#f7a400', 'red', 'black', 'The Hundred'],
  'manchester originals': ['#111111', '#f7941d', '#5bc2e7', 'black', 'orange', 'The Hundred'], 'oval invincibles': ['#00a99d', '#0b2a5b', '#9be15d', 'teal', 'navy', 'The Hundred'],
  'oval invincibles london': ['#00a99d', '#0b2a5b', '#9be15d', 'teal', 'navy', 'The Hundred'], 'birmingham phoenix': ['#f26522', '#c8102e', '#ffd200', 'orange', 'red', 'The Hundred'],
  'northern superchargers': ['#4b2c84', '#ffd200', '#00a3e0', 'purple', 'yellow', 'The Hundred'], 'super northern chargers': ['#4b2c84', '#ffd200', '#00a3e0', 'purple', 'yellow', 'The Hundred'],
  'london spirit': ['#001c4b', '#c9a34a', '#5bc2e7', 'navy', 'gold', 'The Hundred'], 'trent rockets': ['#ffd100', '#111111', '#e4002b', 'yellow', 'black', 'The Hundred'],
  // PSL
  'karachi kings': ['#00519c', '#e31b23', '#00a1e4', 'blue', 'red', 'PSL'], 'lahore qalandars': ['#00a651', '#ed1c24', '#0b3d2e', 'green', 'red', 'PSL'],
  'islamabad united': ['#e31b23', '#111111', '#f7941d', 'red', 'black', 'PSL'], 'peshawar zalmi': ['#ffd200', '#111111', '#7a1631', 'yellow', 'black', 'PSL'],
  'quetta gladiators': ['#6a2c91', '#ffd200', '#3b1a52', 'purple', 'yellow', 'PSL'], 'multan sultans': ['#1a8f5e', '#0a3d62', '#9be15d', 'green', 'navy', 'PSL'],
  // BBL
  'sydney sixers': ['#ec008c', '#111111', '#ff7ac8', 'magenta', 'black', 'BBL'], 'sydney thunder': ['#a6ce39', '#111111', '#5a7d1a', 'lime green', 'black', 'BBL'],
  'melbourne stars': ['#00a651', '#111111', '#7fdc9f', 'green', 'black', 'BBL'], 'melbourne renegades': ['#e2231a', '#111111', '#7a0b0b', 'red', 'black', 'BBL'],
  'brisbane heat': ['#00b5e2', '#0b2a5b', '#5bd2f0', 'aqua blue', 'navy', 'BBL'], 'hobart hurricanes': ['#693b97', '#111111', '#a77bd1', 'purple', 'black', 'BBL'],
  'perth scorchers': ['#f58220', '#111111', '#ffb26b', 'orange', 'black', 'BBL'], 'adelaide strikers': ['#0083c3', '#111111', '#7fd0f2', 'blue', 'black', 'BBL'],
  // SA20
  'joburg super kings': ['#fdb913', '#0081e9', '#f26522', 'yellow', 'blue', 'SA20'], 'mi cape town': ['#004ba0', '#d1ab3e', '#00a1e4', 'blue', 'gold', 'SA20'],
  'paarl royals': ['#ea1a85', '#254aa5', '#f6a1c9', 'pink', 'blue', 'SA20'], 'pretoria capitals': ['#17479e', '#ef1b23', '#0b2a6f', 'blue', 'red', 'SA20'],
  "durban's super giants": ['#0a4595', '#00b5e2', '#f15a29', 'blue', 'aqua', 'SA20'], 'durban super giants': ['#0a4595', '#00b5e2', '#f15a29', 'blue', 'aqua', 'SA20'],
  'sunrisers eastern cape': ['#ff822a', '#111111', '#e04b00', 'orange', 'black', 'SA20'],
  // ILT20
  'abu dhabi knight riders': ['#3a225d', '#b3a123', '#5b3a8e', 'purple', 'gold', 'ILT20'], 'desert vipers': ['#c8102e', '#111111', '#f2b928', 'red', 'black', 'ILT20'],
  'dubai capitals': ['#17479e', '#ef1b23', '#0b2a6f', 'blue', 'red', 'ILT20'], 'gulf giants': ['#f58220', '#0b2a5b', '#ffd200', 'orange', 'navy', 'ILT20'],
  'mi emirates': ['#004ba0', '#d1ab3e', '#00a1e4', 'blue', 'gold', 'ILT20'], 'sharjah warriorz': ['#d4202c', '#0b2a5b', '#f2b928', 'red', 'navy', 'ILT20'], 'sharjah warriors': ['#d4202c', '#0b2a5b', '#f2b928', 'red', 'navy', 'ILT20'],
  // Major League Cricket
  'texas super kings': ['#fdb913', '#0081e9', '#f26522', 'yellow', 'blue', 'MLC'], 'mi new york': ['#004ba0', '#d1ab3e', '#00a1e4', 'blue', 'gold', 'MLC'],
  'los angeles knight riders': ['#3a225d', '#b3a123', '#5b3a8e', 'purple', 'gold', 'MLC'], 'san francisco unicorns': ['#e4002b', '#111111', '#f2b928', 'red', 'black', 'MLC'],
  'seattle orcas': ['#0b7a75', '#111111', '#7fd6cf', 'teal', 'black', 'MLC'], 'washington freedom': ['#002868', '#bf0a30', '#ffffff', 'navy', 'red', 'MLC'],
  // BPL
  'comilla victorians': ['#c8102e', '#111111', '#f2b928', 'red', 'black', 'BPL'], 'rangpur riders': ['#0b8a4a', '#f2b928', '#0b3d2e', 'green', 'gold', 'BPL'],
  'fortune barishal': ['#e4002b', '#0b2a5b', '#f2b928', 'red', 'navy', 'BPL'], 'khulna tigers': ['#f58220', '#111111', '#ffd200', 'orange', 'black', 'BPL'],
  'sylhet strikers': ['#ec008c', '#111111', '#ff7ac8', 'pink', 'black', 'BPL'], 'chattogram challengers': ['#00b5e2', '#111111', '#0b2a5b', 'sky blue', 'black', 'BPL'], 'dhaka capitals': ['#17479e', '#ef1b23', '#0b2a6f', 'blue', 'red', 'BPL']
};
const BRAND_LEAGUES = ['International', 'IPL', 'PSL', 'BPL', 'ILT20', 'The Hundred', 'BBL', 'SA20', 'MLC', 'Domestic', 'Other'];
export { BRAND_PRESETS };
