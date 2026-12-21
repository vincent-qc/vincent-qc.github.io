set -eu
for i in 0 1 2 3; do
 node hierarchy.mjs score "$i" > "runs/dagger1/plans$i.jsonl" &
done
wait
