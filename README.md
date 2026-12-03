# Life in the UK flashcards

Quizzes, practice tests and flashcards for the Life in the UK Test, with a printable version. It is a plain static site: no build step and nothing to install. It works on phones and computers.

- `index.html` is the front page: ten-question rounds, a 60-second race and a practice test with 24 questions in 45 minutes.
- `learn.html` has the flashcards. On a phone you can swipe them.
- `album.html` shows the stamps earned by learning cards, keeping a streak and passing practice tests.
- `stats.html` shows progress: answers by day, right answers by topic, test scores and the questions missed most. You can save a copy there and load it on another device.
- `print.html` makes A4 pages: double-sided cards, fold-over cards or a question and answer list.
- `cards/` holds the questions, one line per card. Edit these files to change the cards. The top of each file explains the format.
- `progress.js` holds the rules for streaks and stamps.

Progress is saved only in the visitor's own browser. Saved progress is tied to a card's question, so rewording a question resets that card.

## The quiz

733 of the 835 cards have four answers to choose from, and only those appear in quizzes and practice tests. The wrong answers were written for this site. The other cards, mostly ones that ask for a list, are flashcards only.

## About the questions

The Home Office does not publish the real test questions. These cards are original and cover the facts in the handbook the test is based on, *Life in the United Kingdom: A Guide for New Residents* (3rd edition). Where a fact has changed since the handbook was printed, the card says so in its note.

The cards have been checked against two online copies of the handbook text, but not against the publisher's own edition.

This is an unofficial study aid. Check it against the handbook and [GOV.UK](https://www.gov.uk/life-in-the-uk-test).

## Publishing on GitHub Pages

1. Push this folder to a public GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then the `main` branch and the `/ (root)` folder, and save.

The site appears at `https://<username>.github.io/<repository>/` after a minute or two.
