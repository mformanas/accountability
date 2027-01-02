# Two branches, two sites (Jan 2, 2027)

- **main** is the real app: https://mformanas.github.io/accountability/ . It reads and writes the Sheet. It has no demo.
- **test** is where all new work goes. It builds the test site: https://mformanas.github.io/accountability/test/ ,
  on sample data only (never the Sheet, no Google sign-in). The Test box in the corner has New person, Empty and Refill.
- A change reaches main only on Manas's word, by merging test into main.
- Rule (Manas, Jan 2): the test site never asks for a Google sign-in, New person's walk-through included. Keep
  NEXT_PUBLIC_GOOGLE_CLIENT_ID empty in the test build (pages.yml).
- Old ?demo=1 / ?demo=new / ?demo=empty addresses on the real app open the same page on the test site.
- v1.0 is the version Manas approved on Jan 1, 2027 (demo and real matched). pre-switch-2027-01-01 is the earlier go-back point.

How to push:

1. `git fetch origin && git checkout test && git pull --rebase origin test`, make the change, push to **test**.
2. test-push.yml then asks pages.yml (which always runs from main) to rebuild both sites; the real part is rebuilt from
   main as it is. Check the change at /accountability/test/.
3. Only when Manas says so: `git checkout main && git pull && git merge --ff-only test` (or a normal merge) and push main.
4. To bring a change made straight on main (rare, his word only) into test: `git checkout test && git merge main`.

How the build tells them apart: NEXT_PUBLIC_SITE=real|test (lib/site.ts), set in .github/workflows/pages.yml.
