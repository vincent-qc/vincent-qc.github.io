*Teamfight Tactics, solved exactly 2746 days after launch.*

Vincent Qi · Jan 1, 2027 · [Substack](https://vincentqc.substack.com/p/building-a-tft-simulator-using-stochastic) · [View on GitHub](https://github.com/vincent-qc/gymfight-tactics)

<br>

[![Gymfight Tactics](/writings/gymfight-tactics-banner.svg)](https://github.com/vincent-qc/gymfight-tactics)

<br>

## Introduction

In Teamfight Tactics (TFT), eight players compete to build the strongest team. Between rounds, you buy champions, combine items, and decide where each unit should stand. Once combat starts, the units fight on their own. You can spend an entire planning phase optimizing your champions one hex to the left, only to have the opponent’s Yasuo two shot your backline. So, how do we prevent this?

Well, we can use reinforcement learning to easily solve this problem[^bots], as had been done before in chess, catan, and poker. An agent can try different decisions and learn from the outcomes, and come up with board compositions better than humans... but only if we had an accurate RL Environment to train in.

### Simulator Ideas

So how do we build a simulator for a game whose rules we only partly know?

Our first idea might be to reconstruct the game from official published data — after all, TFT is heavily known for having extremely precise stats regarding champions, augments, and even loot table odds. However, while Riot publishes champion stats and ability descriptions, a simulator has to resolve interactions that the descriptions leave open. For instance, knowing how much damage a spell deals tells us very little about whether it lands before a shield goes up. Therefore, we can’t simply rely on published sources, and must find a way to resolve ambigous interactions and mechanics.

We might also think to learn a world model directly from gameplay footage. However, predicting video would also mean learning to reproduce the animations, camera movements, and visual effects in each frame, which would waste valuable compute resources. For training an agent, what we need from a fight is much simpler; we just need to know how the state of the game changes given a starting input.

So, how exactly do we solve these problems?

## Stochastic Code World Models

A _Code World Model (CWM)_ is a type of model that predicts latent change **not** through a learned neural net, but rather, a set of programmed inference rules (in python). In TFT, this might look like a program that takes the two starting boards, plays them out frame by frame, and predicts the outcome (winner, and final board state).

Normally, Code World Models depend on having a team of subagents examine data, and make changes according to contradictory observations. But in TFT, randomness is a key element of games, and the same inputs do not always result in the same outcome (critical strikes, Qiyana’s ability, etc).

So it an agent finds a contradiction, how do we tell luck apart from our CWM being wrong? And how do we efficiently update the model if the data is naturally noisy?

To answer this, we develop _Stochastic Code World Models (SCWM),_ where we introduce three new contributions:

1.  **Model Parameters as Distributions:** Instead of maintaining hardcoded parameters for the CWM, we maintain a probability distribution for each parameter depending on its type. For instance, we can use a Gaussian distribution to model an unknown cast timing, and a Bernoulli distribution to model if a cast should even occur.
    
2.  **Monte Carlo Estimation:** Instead of computing outcomes directly, we sample parameters according to the distributions, and run MC simulations for $k$$ iterations. By taking the expected outcome, and observing the subdominant modes, we can isolate the effects of noisy data. For instance, if a game indicates that Team A won, and out MC simulation showed that Team A won only in 20% of games, the agents are given a signal that the data is possibly just lucky.
    
3.  **Explore with Curiosity:** We propose assigning an ‘uncertainty’ score to all parameterized mechanics. Then, by selecting data that covers mechanics with the highest total uncertainty score, we are performing (in expectation) the most efficient update to the WM. This idea is similar to [exploration by disagreement](https://proceedings.mlr.press/v97/pathak19a.html) in reinforcement learning.

## Methodology

### Building the Initial World Model

Most general rules of TFT are well documented, such as how carousels work, how augments are selected, and more. To begin, we first reconstruct core gameplay rules, add champions and write sharable rules for how they move, choose targets, attack, and cast spells.

We then assign fixed values for publicly known stats and behaviors, such as champion health, item abilities, and ability scaling formulas. However, for values and behaviors we are unsure of, we assign a probability distribution and and initial uncertainty score of 1.0. [^distribution]]

For instance, we can look up the base damage of Ziggs’s bomb in [CommunityDragon](https://www.communitydragon.org/) and check for changes in [Riot’s patch notes](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/). Our best estimate of the delay from cast to impact is 0.8 seconds, so we assign it a base uniform distribution of $\mathbf{U}[0.64, 0.96]$$.

### Learning from Replays

Once the base SCWM is complete, our agents begin training the parameters on observed video data. Agents will reconstruct each fight's starting state $x$ from the recording, including both players' units, positions, star levels, items, and augments. Monte Carlo simulations are then run, and the results are compared to the source video. If there exists a discrepancy between final outcomes, the agent will revisit the video and simulation frame by frame, until it reaches the first contradiction; then, it hypothesizes rule changes that could improve the outcome of this fight.

Moreover, during simulation, we draw parameters $\theta \sim q$ and use a random seed to generate the in-game chance events $\xi$. Under our rules $r$, the simulator produces a final board $\hat y = S_r(x,\theta,\xi)$. By computing a loss between final boards (this will be explained in more detail later), we can use Hooke-Jeeves method to update rules effectively.

### Finding the First Disagreement

One wrong decision can cause several later discrepancies, so often times, large errors might only be caused by the first contradiction. During training, we compare the visible events in chronological order and look for the earliest point where the replays consistently diverge from the recording. At this point, we check the involved champions or items, and trace its computation backwards until we find all involved parameters. Note that if our Monte Carlo simulations revealed a secondary or tertiary mode that is equal to the video’s outcome, we assign a lesser learner rate, as the video’s outcome may be explained via luck.

To visualize the full training loop, observe Figure 1 below.

[![A recording and three replays agree on movement but disagree on the first target. The proposed change is then tested across fights.](/writings/combat-calibration.svg)](/writings/combat-calibration.svg)

_Figure 1: An example training loop where we select the best update that reduces total loss._

This example training loop might have a unit move from C3 to D3 in the recording and in all three replays. It then attacks A in the recording, but B in our simulations. We thus reach a contradiction, and trace the possible causes, which start from range values and target priorities.

### Measuring Replay Error

Similar to traditional ML, the most obvious issue that occurs here is overfitting. To achieve the lowest possible loss in training, we could just simply write a rule for every single exception. But this would obviously be incorrect, and inadvisable.

Thus, we want a compact set of rules that explains many fights. We express this tradeoff as

$$
\min_{r,q}\; \Big(\mathbb{E}[\ell(y,\hat y)] + \lambda C(r)\Big).
$$

The first term measures how closely the simulated final board $\hat y$ matches the recorded board $y$, averaged over fights and random draws. The second term penalizes the complexity $C(r)$ of the rules. A larger $\lambda$ means a more complicated rule needs to reduce the error by more to justify adding it.

Furthermore, two replays can predict the same winner and even the same number of survivors while disagreeing about who lived and where they ended up. We want to give partial credit for getting some of those details right. As such, we define the loss and complexity as

$$
\ell = 0.40 B + 0.25 S + 0.25 J + 0.10 D.
$$

and

$$
C(r) = \sum_{j=1}^{m} \mathbf{1}\left[r_j \ne r_j^{(0)}\right]
$$

where

- $B$ is 1 if the survivors or any of their known final positions differ, and 0 otherwise.
- $S$ is 1 if the survivor sets differ, and 0 otherwise. We track individual copies of each champion.
- $J=1-\frac{|A\cap\hat A|}{|A\cup\hat A|}$ is the Jaccard distance between the recorded and simulated survivor sets $A$ and $\hat A$. It measures how much the two sets differ.
- $D$ is the average error over recorded survivors whose final hex we know. A unit $d$ hexes out of place contributes $\min(d/4,1)$. A missing unit contributes 1.
- $r_j^{(0)}$ is the baseline rule, and $r_j$ is the rule after updates.

For instance, suppose two units survive the recorded fight. A replay keeps both alive but places each one hex away from its recorded position. We miss the exact board, but the survivor sets match. That gives us $B=1$, $S=J=0$, and $D=1/4$, for a loss of $0.40+0.10/4=0.425$.

Now suppose the replay leaves two entirely different units alive. The survivor count is still correct, but the sets have no overlap and both expected units are missing. All four terms equal 1, so the loss rises to 1.

### Comparing Rule Changes

But you might ask, what happens if a change that fixes one fight makes ten others worse? To measure its effect across fights, we sample of set of $N$ rounds with the same $K$ random seeds before and after each change, where the set of $N$ rounds contains our original round. That is, once a rule change is identified from one video, we only make the update if it generalizes across existing data.

For each round $i$ and seed $k$, we compare the simulated board $\hat y_{ik}$ with the recorded board $y_i$. Averaging over all $NK$ replays gives us the Monte Carlo estimate

$$
\widehat L(r,q) = \frac{1}{NK}
\sum_{i=1}^{N}\sum_{k=1}^{K}\ell(y_i,\hat y_{ik}).
$$

Our search first favors the version that reproduces the most final boards exactly. We break ties by counting exact survivor matches, then by minimizing the estimated loss $\widehat L$. When all three scores tie, we choose the version with fewer edits.

[^bots]: We do not encourage training bots to play real games as per Riot TOS.


## Results

We set aside **50 combat rounds from 14 Set 19 games** for validation, and then we validated our simulator by sampling plausible configurations (useful when we could not see a detail like an opponent’s augment), and comparing Monte Carlo expected results against the actual results.

To fix a perspective, for each round, we picked the side that won more simulations. We predicted the correct winner in **78%** of the time, and counted the one tie as a miss.

But what about the 11 rounds we missed? In five of them, our Monte Carlo simulations gave the winning team at least a 10% chance of victory. In a real game, a single lucky crit can swing a fight. As such, we tolerate randomness by counting simulations where at least 10% of Monte Carlo samples yield the correct result; and under these assumptions, we find that our accuracy rises to **88%**.

Even when we get the winner right, we can get the final board wrong. That matters in TFT because each surviving unit can cost the losing player HP.

For instance, in a fight we studied separately, all four units on the winning side survived. Our simulator picked the right winner every time but kept all four alive just once in 200 tries. After tracing the rules, we found that we’d missed the bonus armor and magic resist Amumu gets when he starts without an adjacent ally. When we added that bonus and reran the same 200 simulations, all four survived 194 times. The winner stayed the same in every replay.

We also trained a small agent in [Gymfight Tactics](https://github.com/vincent-qc/gymfight-tactics) and compared the teams it built with the ones in our replay set. Could it discover a combination we’d never seen in those replays?

We jumpstarted the agent with a simple dataset showing it how to buy units, and build vertical-only comps. We note that during training, we use domain randomization to sample parameters during training; this idea is inspired from robotics, where we are able to train a robust agent despite having a biased/incorrect environment.

After further training, the agent learned an Ahri–Yuumi comp that similar to the one on [TFT Academy](https://tftacademy.com/tierlist/comps/set-19-ahri-yuumi), without ever having this composition in the training data. Furthermore, it also rediscovered a [Jax comp](https://tftanalytics.com/en/comps/jax-reroll) from the same meta. This suggests that while our simulator might not be perfectly accurate, with domain randomization, it can nevertheless produce a robust representation of the actual game.

## So now... What?

A simulator lets us ask how a decision changes our chances of winning across many possible fights. For instance, we can move a carry one hex to the left, replay both formations against the same opponents, and see how often that move buys the carry enough time to cast. Building a TFT agent is simply a matter of RL now.

However, **we do not encourage training agents to cheat, or to play the real game**. Much like chess engines, we hope Gymfight Tactics and training TFT agents will help us learn more about the game, and about RL environments itself.

_Thus, please keep experiments in the simulator and leave live games to the players._

[^distribution]: Updates to a distribution can either change the parameters of the distribution, or change the type of distribution entirely.
