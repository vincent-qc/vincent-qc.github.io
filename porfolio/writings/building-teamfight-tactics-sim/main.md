*Teamfight Tactics, solved exactly 2746 days after launch.*

Vincent Qi · Jan 1, 2027 · [Substack](https://vincentqc.substack.com/p/building-a-tft-simulator-using-stochastic) · [View on GitHub](https://github.com/vincent-qc/gymfight-tactics)

<br>

[![Gymfight Tactics](/writings/gymfight-tactics-banner.svg)](https://github.com/vincent-qc/gymfight-tactics)

<br>

## Introduction

In Teamfight Tactics (TFT), eight players compete to build the strongest team. Between rounds, you buy champions, combine items, and decide where each unit should stand. Once combat starts, the units fight on their own. You can spend an entire planning phase optimizing your champions one hex to the left, only to have the opponent's Locke (an assasin type) two shot your backline. So, how do we prevent this?

Well, we can use reinforcement learning to easily solve this problem[^bots], as had been done before in chess, catan, and poker. An agent can try different decisions and learn from the outcomes, and come up with board compositions better than humans... but only if we had an accurate RL Environment to train in.

### Simulator Ideas

So how do we build a simulator for a game whose rules we only partly know?

Our first idea might be to reconstruct the game from official published data — after all, TFT is heavily known for having extremely precise stats regarding champions, augments, and even loot table odds. However, while Riot publishes champion stats and ability descriptions, a simulator has to resolve interactions that the descriptions leave open. For instance, knowing how much damage a spell deals tells us very little about whether it lands before a shield goes up. Therefore, we can't simply rely on published sources, and must find a way to resolve ambigous interactions and mechanics.

We might also think to learn a world model directly from gameplay footage. However, predicting video would also mean learning to reproduce the animations, camera movements, and visual effects in each frame, which would waste valuable compute resources. For training an agent, what we need from a fight is much simpler; we just need to know how the state of the game changes given a starting input.

So, how exactly do we solve these problems?

## Stochastic Code World Models

A *Code World Model (CWM)* is a program that predicts how a system moves from one state to the next. In TFT, the program takes two starting boards and plays out the fight one movement, attack, or spell at a time.

There are two reasons a replay might differ from the fight we observed. Some events are random even when we know the rules perfectly. Other events depend on rules we’re still trying to figure out. For instance, a lucky critical strike can change the winner of a fight. So can an error in our estimate of when a spell lands. How do we tell the two apart?

Our *Stochastic Code World Model (SCWM)* lets us vary those two sources of uncertainty separately. We use it to answer two questions.

1. **What outcomes are plausible?** We sample uncertain parameters and replay the same starting state with different random seeds. The fraction of replays in which an event occurs gives us a Monte Carlo estimate of its probability under the model.
2. **Which observations would teach us the most?** We compare the predictions of several plausible rules. When those predictions disagree, watching what actually happened can help us decide between them. This idea is similar to [exploration by disagreement](https://proceedings.mlr.press/v97/pathak19a.html) in reinforcement learning.

## Methodology

### Turning Tooltips into Code

We write rules for how units move, choose targets, attack, and cast spells. We keep published values fixed and assign a probability distribution to each parameter we’re unsure about. The distribution describes the values we think are worth testing. For a timing shared by all copies of a champion, we draw one value per fight and use it for every copy.

For instance, we can look up the base damage of Ziggs’s bomb in [CommunityDragon](https://www.communitydragon.org/) and check for changes in [Riot’s patch notes](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/). Our best estimate of the delay from cast to impact is 0.8 seconds. We sample that delay uniformly between 0.64 and 0.96 seconds. The range reflects our uncertainty about the timing. Ziggs could have exactly the same delay every time he casts in the actual game.

### Learning from Replays

Our agents reconstruct each fight’s starting state $x$ from the recording, including both players’ units, positions, star levels, items, and augments. When testing a rule change, we hold $x$ fixed across replays. For each replay, we draw parameters $\theta \sim q$ and use a random seed to generate the in-game chance events $\xi$. Under our rules $r$, the simulator produces a final board $\hat y = S_r(x,\theta,\xi)$.

A fight tells us about a rule only to the extent that changing the rule changes something we can observe. If every plausible setting predicts the same sequence of events, seeing that sequence gives us little reason to prefer one setting over another. The most useful fights are the ones where the alternatives make different predictions and the recording shows which prediction came true.

For instance, suppose a shield goes up one second after Ziggs casts. Every delay in our range puts the bomb first, so seeing the bomb land before the shield tells us little about the delay. Now suppose the shield goes up after 0.75 seconds and absorbs the hit. If we can time both events reliably, we can rule out delays shorter than 0.75 seconds.

We can use the same principle to choose which recordings to inspect first. For movement, we simulate the opening two seconds under three plausible rules. For each unit, we compare the distributions of its position and whether it’s still alive. We average that disagreement across units and review the highest-scoring fights first.

### Finding the First Disagreement

One wrong decision can cause several later discrepancies. We compare the visible events in chronological order and look for the earliest point where the replays consistently diverge from the recording. That gives us a place to start testing explanations. We also check whether a different random draw or an error in the reconstructed starting state could explain what we saw.

For instance, in Figure 1, the unit moves from C3 to D3 in the recording and in all three replays. It then attacks A in the recording and B in every replay. The damage numbers differ too, but A and B might have different armor. We check range and target priority first.

[![A recording and three replays agree on movement but disagree on the first target. The proposed change is then tested across fights.](/writings/combat-calibration.svg)](/writings/combat-calibration.svg)

*Figure 1. We trace the first disagreement to a possible cause and test a proposed change on the same boards and seeds. Circles show the error under the current rules and diamonds show the error after the change. Here the change improves fights A and C but makes fight B worse.*

### Measuring Replay Error

We want a compact set of rules that explains many fights. We could reproduce any single fight by writing a special case for it, but that would tell us little about the next one. We express this tradeoff as

$$
\min_{r,q}\; \Big(\mathbb{E}[\ell(y,\hat y)] + \lambda C(r)\Big).
$$

The first term measures how closely the simulated final board $\hat y$ matches the recorded board $y$, averaged over fights and random draws. The second term penalizes the complexity $C(r)$ of the rules. A larger $\lambda$ means a more complicated rule needs to reduce the error by more to justify adding it.

Two replays can predict the same winner and even the same number of survivors while disagreeing about who lived and where they ended up. We want to give partial credit for getting some of those details right. We use the following loss for each replay.[^scoring]

$$
\ell = 0.40 B + 0.25 S + 0.25 J + 0.10 D.
$$

- **Exact board.** $B$ is 1 if the survivors or any of their known final positions differ, and 0 otherwise.
- **Survivor identities.** $S$ is 1 if the survivor sets differ, and 0 otherwise. We track individual copies of each champion.
- **Survivor overlap.** $J=1-\frac{|A\cap\hat A|}{|A\cup\hat A|}$ is the Jaccard distance between the recorded and simulated survivor sets $A$ and $\hat A$. It measures how much the two sets differ.
- **Position error.** $D$ is the average error over recorded survivors whose final hex we know. A unit $d$ hexes out of place contributes $\min(d/4,1)$. A missing unit contributes 1.

For instance, suppose two units survive the recorded fight. A replay keeps both alive but places each one hex away from its recorded position. We miss the exact board, but the survivor sets match. That gives us $B=1$, $S=J=0$, and $D=1/4$, for a loss of $0.40+0.10/4=0.425$.

Now suppose the replay leaves two entirely different units alive. The survivor count is still correct, but the sets have no overlap and both expected units are missing. All four terms equal 1, so the loss rises to 1.

### Comparing Rule Changes

A change that fixes one fight can make another worse. To measure its effect across fights, we replay the same $N$ rounds with the same $K$ random seeds before and after each change. Pairing the seeds helps keep a lucky run from deciding which version we choose.

For each round $i$ and seed $k$, we compare the simulated board $\hat y_{ik}$ with the recorded board $y_i$. Averaging over all $NK$ replays gives us the Monte Carlo estimate

$$
\widehat L(r,q) = \frac{1}{NK}
\sum_{i=1}^{N}\sum_{k=1}^{K}\ell(y_i,\hat y_{ik}).
$$

Our search first favors the version that reproduces the most final boards exactly. We break ties by counting exact survivor matches, then by minimizing the estimated loss $\widehat L$. When all three scores tie, we choose the version with fewer edits. That’s how we favor simpler rules in practice without setting a numerical value for $\lambda$.

Before adopting a change, we check it on a separate set of fights and inspect individual regressions. If the evidence still fits several explanations, we keep those alternatives open.

[^bots]: We do not encourage training bots to play real games as per Riot TOS.

[^scoring]: An exact match scores 0. If neither board has survivors, we set $J=0$. If no final positions are known, we set $D=0$. We assign a loss of 1 to any replay that cuts off before the fight ends.

## Results

We set aside **50 combat rounds from 14 Set 19 games** for validation, and then we validated our simulator by sampling plausible configurations (useful when we could not see a detail like an opponent’s augment), and comparing Monte Carlo expected results against the actual results.

To fix a perspective, for each round, we picked the side that won more simulations. We predicted the correct winner in **78%** of the time, and counted the one tie as a miss.

But what about the 11 rounds we missed? In five of them, our Monte Carlo simulations gave the winning team at least a 10% chance of victory. In a real game, a single lucky crit can swing a fight. As such, we tolerate randomness by counting simulations where at least 10% of Monte Carlo samples yield the correct result; and under these assumptions, we find that our accuracy rises to **88%**.

Even when we get the winner right, we can get the final board wrong. That matters in TFT because each surviving unit can cost the losing player HP.

For instance, in a fight we studied separately, all four units on the winning side survived. Our simulator picked the right winner every time but kept all four alive just once in 200 tries. We’d missed the bonus armor and magic resist Amumu gets when he starts without an adjacent ally. When we added that bonus and reran the same 200 simulations, all four survived 194 times. The winner stayed the same in every replay.

We also trained a small agent in Gymfight Tactics and compared the teams it built with the ones in our replay set. Could it discover a combination we’d never seen in those replays?

The 54 starting boards in our original replay set included 5 Hyperpop and 5 True Damage, but none paired Ahri with Yuumi. The agent learned an Ahri–Yuumi comp that looked remarkably similar to the one on [TFT Academy](https://tftacademy.com/tierlist/comps/set-19-ahri-yuumi). It also rediscovered a [Jax comp](https://tftanalytics.com/en/comps/jax-reroll) from the same meta.

## So now... What?

A simulator lets us ask how a decision changes our chances of winning across many possible fights. For instance, we can move a carry one hex to the left, replay both formations against the same opponents, and see how often that move buys the carry enough time to cast.

That’s how we’d like people to use Gymfight Tactics. Much like a chess engine, it gives us a way to study decisions after a game and try ideas we missed while playing. *Please keep experiments in the simulator and leave live games to the players.*
