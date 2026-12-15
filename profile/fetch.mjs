// Reads public GitHub numbers for the profile cards into profile/data/github.json.
// Needs GITHUB_TOKEN (the Actions token is enough). Without one it prints a note and exits 0,
// and render.mjs falls back to sample data with a "Sample data" label.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.dirname(new URL(import.meta.url).pathname);
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN: skipping fetch, cards will use sample data.'); process.exit(0); }

const gql = async (query, variables) => {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (!r.ok || j.errors) throw new Error(JSON.stringify(j.errors || j).slice(0, 500));
  return j.data;
};

const { user } = await gql(`query($login: String!) {
  user(login: $login) {
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      totalCommitContributions restrictedContributionsCount
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }
    repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, first: 100) {
      totalCount
      nodes { stargazerCount languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } } }
    }
  }
}`, { login: cfg.username });

const cc = user.contributionsCollection;
const days = cc.contributionCalendar.weeks.flatMap(w => w.contributionDays).map(d => ({ date: d.date, count: d.contributionCount }));
const langs = {};
for (const repo of user.repositories.nodes)
  for (const e of repo.languages.edges) langs[e.node.name] = (langs[e.node.name] || 0) + e.size;

const data = {
  fetchedAt: new Date().toISOString(),
  commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
  prs: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  stars: user.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0),
  repos: user.repositories.totalCount,
  followers: user.followers.totalCount,
  totalContributions: cc.contributionCalendar.totalContributions,
  days,
  languages: langs,
};
fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
fs.writeFileSync(path.join(dir, 'data', 'github.json'), JSON.stringify(data, null, 1));
console.log(`fetched: ${data.totalContributions} contributions, ${data.repos} repos, ${Object.keys(langs).length} languages`);
