# Life in the UK flashcards

Flashcards for the Life in the UK Test, with a printable version. It is a plain static site: no build step and nothing to install.

- `index.html` is the study page. It remembers which cards you know in your browser.
- `print.html` makes A4 pages: double-sided cards, fold-over cards or a question and answer list.
- `cards/` holds the questions, one line per card. Edit these files to change the cards.

## About the questions

The Home Office does not publish the real test questions. These cards are original and cover the facts in the handbook the test is based on, *Life in the United Kingdom: A Guide for New Residents* (3rd edition). Where a fact has changed since the handbook was printed, the card says so in its note.

The cards have been checked against two online copies of the handbook text, but not against the publisher's own edition.

This is an unofficial study aid. Check it against the handbook and [GOV.UK](https://www.gov.uk/life-in-the-uk-test).

## Publishing on GitHub Pages

1. Push this folder to a public GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then the `main` branch and the `/ (root)` folder, and save.

The site appears at `https://<username>.github.io/<repository>/` after a minute or two.
