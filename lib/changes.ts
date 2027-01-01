// What the detail pages add up is kept until a refresh (his Dec 27 rule), and nothing is fetched again on its own. A
// goal he changes or something he logs is his own change, though, so this number moves and the next page adds up afresh.
let version = 0;
export const bumpData = () => {
  version++;
};
export const dataVersion = () => version;
