*To all my friends, acquaintances, and strangers who scheduled their technicals in less than a week.*

Vincent Qi · February 2, 2026 · [Substack](https://vincentqc.substack.com/p/beyond-the-technical-interview)

## Types of Interviews

To preface, there are many flavors of interviews that you might get asked. For one, your technical might consist of only one question, or two. In others, it might be one question with a long follow-up. You might find yourself praying that your code passes all the test cases, or you might only have your code skimmed by the interviewer.

The point is that, while the technical interview might seem quite straightforward, there are many variations of interview, where you can subtly optimize your preparation for.

This guide therefore attempts to focus on the core elements[^1] shared between these variations, and how to proceed step by step in the interview.

---

## The Quiz Stage

Some technical rounds begin with a short quiz. This usually comes in the form of a few questions at the beginning, typically to filter out candidates who lied on their resume, or candidates who are clearly not technical at all. You might be asked to describe what an API is, how to keep track of state in React, or what `some View` does in Swift.

One tip is to be honest in this section. A “idk” response is far better than a bs’ed response that the interviewer can clearly see through. One answer shows honesty, the other one shows you lied on your resume.

Heck, in the case you genuinely do not know the answer, try to play it off as your ability to learn. Make it seem like while you don’t have the answer yet, you are open to learning and will figure it out asap if given the job — as compared to just giving a “not sure” answer.

Companies (to my knowledge) which test this include:

- TikTok
- Apple
- Shopify

## The Reasoning Stage

At this stage, you will probably be presented with a leetcode problem. Don’t panic.

If you are asked to read the question, **read it**. Do not let the words go in one ear and out the other. If you are being read the question, listen carefully.

As you go through your first pass of the question, you *must* be taking notes[^2]. Ask your interviewer if its okay for you to take notes as you/they read, and create a space to keep track of important details you might forget (such as an edge cases). It’s also a good way for the interviewer to follow along your chain-of-thought(s).

In Python, I personally use long comments at the beginning of the codespace to take notes in bullet form.

```
"""
- I take notes like this
- I recommend you do the same
...
"""
```

Now that you’ve read the problem, your goal isn’t to come up with a solution immediately. Instead, you want to showcase your thoughts to the interviewer.

Think out loud. Speak clearly. Write as you speak in your notes.

These techniques all help the interview follow along with your reasoning, especially the last one. What I mean is that, after you take notes of the problem, you want to begin taking notes of your thoughts. If the interviewer wants to see how you think, they can just refer to your notes.

By this time, this is what your “workspace” should look like:

```
"""
- Notes about the question
- Maybe edge cases here
- [...]

- Notes about your thoughts here
- E.g.: my initial approach is to use binary search
- [...]
"""
```

Finally, many companies[^3] purposely leave out key details/edge cases to see if you can identify them, and clarify them. Even if you think you have all the details, is best to ask at least one clarifying question to show engagement with the problem. The following examples are ones you can just memorize and ask:

- Can I assume the matrix is a square, or could it be a rectangle?
- What are the input types of \[parameters of the function you need to write\]
- Am I right in thinking that the array can be empty?
- Can you clarify if this integer can ever be negative? Or zero?

Surely one of these questions fits your case regardless of the problem, and make sure to ask one of them if you haven’t asked other clarifying problems already.

And as you get your answer to these problems, write them down in your notespace as well.

```
"""
- Notes about the question
- Maybe edge cases here
- [...]

- Notes about your thoughts here
- E.g.: my initial approach is to use binary search
- [...]

- [question]: [answer]
- Can this matrix be a rectangle: no
"""
```

By the end of the reasoning stage, this is what your notespace should look like.

## Coding Stage

Now, its time to prepare an actual solution.

*Never*, begin by directly jumping into writing actual code. Heck, don’t even think about the actually implementation. We want to come up with a pseudocode solution first. Again, go back to your notespace, and draft up a pseudocode solution at the end. Don’t try to be too detailed — in fact, you should aim to finish writing the pseudocode solution in no more than 5 minutes.

A good example is as follows for [valid parentheses](https://leetcode.com/problems/valid-parentheses/description/):

```
"""
...previous note section

def sol(input):
  PAIRS = create some sort of open/close pair dict
  create stack
  for each char of input:
    check if open bracket (do this by checking char in keys of PAIRS):
      append to stack
    else
      pop from stack, see if it forms pair
  return true if stack empty

  * todo: add handling for popping off empty stack
"""
```

Notice how the pseudocode I write are full sentences. This way, you can simply read off what you are writing, which lets the interviewer better follow your logic. If you forget something important, a great way to avoid modifying the existing pseudocode (and thereby confusing your interviewer) is to create some todos near the end. You can avoid breaking your chain-of-thought this way, and avoid confusing the interviewer by going on a detour[^4].

Once you have your pseudocode write, ask your interviewer verbatim: “Does my pseudocode look right? And if so, can I proceed with a python implementation”.

This is a great way to gauge their response to see if you have:

1. A great solution (usually the interview gives the go-ahead immediately)
2. A solution that works but is confusing (the interview hesitates but gives the go-ahead)
3. Something went wrong (interviewer will let you know, or hesitates a lot)

Depending on your confidence and their response, change your pseudocode solution until you believe you are fully on the right track.

Finally, do not ever proceed from the pseudocode stage unless you are confident on your solution. You don’t want to run into a case where you already wrote one hundred lines of python, but just realized this is a two-pointer problem and not a sliding window problem. Even if you cannot think of the exact solution, its better to ask for hints/direction at the pseudocode stage, than to proceed into code blindly. The point is, once you move on from this stage, you should be able to — with only two braincells — implement your solution.

Now that you have have a pseudocode solution, you should begin writing up the final solution. Copy your pseudocode into a comment above the function you want to implement (for ease of reading) and begin translating line by line. At this stage, you can talk less to your interviewer, but do let him know that you will be going nonverbal.

## Submission Stage

Now that you have finished your code. Let your interviewer know.

But do not submit your code just yet. Ask if you can “dry-run” your code. What you want to do is, come up with a few basic test cases that you can simulate by hand; I tend to avoid using the examples that are provided, since sometimes your solution might be tunnel visioned into only solving those test cases.

With your new test case, go back to your notespace, and create a blank section that you can freely write in. We are about to do something very similar to what we did back in AP CSA, 15-112, or \[insert college introductory programming course\].

Essentially, you want to use the notespace you created to walk through the code line by line, keeping track of initialized variables and their values. Write down variables as they appear, delete them if they go out of scope, and keep track of arrays/maps/sets and their values. You don’t have to talk through every line, but do try to make a conscious effort to not skip over chunks (since this is how you will catch errors). Though, if you are tracing through a loop/recursion, its fine to skip a few iterations for the sake of time. Ideally, you want to complete a single dry-run in one to two minutes.

If you find a bug, investigate it and fix the code, but if you successfully pass the dry run, now you can ask your interviewer for a full review/submission.

## Debugging Stage

If you pass all tests, you can freely ignore this stage. If something bad occurs however…

You might think that having your code break after claiming it works is bad. Don’t worry, it is. Unless you can fix them before the interviewer calls time.

First, reread your code to see if there are big picture ideas that you implemented incorrectly. Common mistakes include forgetting to add else clauses, incorrect use of \>= vs \>, or similar.

The time window is shrinking now, and your goal should be eliminate all bugs as fast as possible. Instead of adding a print statement, and rerunning, add ten print statements at different locations (though don’t clog your terminal). This way, you can find the source of error at a significantly faster rate.

Also, please be familiar with your language’s error messages (and avoid using JS or C for this reason). You do not want to be confused about an error message, and definitely should avoid asking your interviewer what it means. A good way to practice this if you haven’t already, is to ask ChatGPT to generate buggy code that covers many different types of errors, and debug each of them yourself.

## Conclusion

Beyond the actual problem-solving portion of technical interviews, it’s just as important to practice the flow of it. Your interviewers will come from different backgrounds — some follow along just by talking, while others need to read notes. You want to optimize your interview flow so that it is trivial to understand your thoughts, your reasoning, and your approach to problems. Have a friend mock you, ask ChatGPT, whatever goes.

Practice a ton, and good luck on your interviews!

[^1]: Most interviews follow this structure of grading: quiz, reasoning, correctness, debugging.

[^2]: Too many people don’t do this. You can instantly stand out from ~50% of other candidates who perform all else equal to you.

[^3]: OpenAI is notorious for this.

[^4]: Realistically, the interviewer is able to follow along. But these minor optimizations stack up fairly quick, and delegating work (thinking) to your interviewer is never good.
