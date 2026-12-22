# CoaDesk

Lot release decisions against the specification each customer actually signed.

Live site: **https://haha4749-pixel.github.io/coa-desk/**

A COA lists what was tested. It does not say whether this lot may ship, to which customer,
against which version of the specification. CoaDesk compares recorded results with the limits
that apply to a product **and** a customer, prints the decision with the rule that produced it,
and puts the specification version on the document.

Static site: no server, no build step, no network calls at runtime, no analytics. All workspace
data stays in the browser's IndexedDB. Every verdict is arithmetic on the numbers entered; there
is no AI model in the product.

## Pages

| Path | What it is |
| --- | --- |
| `/` | Landing page: how it works, pricing, what the build does not do |
| `app.html` | The workspace (dashboard, products, specifications, lots, review, log, settings) |
| `tools/coa-precheck.html` | Free COA pre-check: the six items a receiving site needs, checked in the page |
| `guides/` | Twenty-three written guides on COAs and lot release |
| `methodology.html` | Rules R1–R10, rounding, LOQ and unit conventions |
| `privacy.html`, `terms.html`, `refund.html` | Data handling, plain terms and the refund policy |

## Languages

The workspace has an English, Spanish and French switcher. The sample guide on the dashboard
follows it (text in `assets/js/i18n-firstrun.js`; English is the text shown before). On the
landing page the one-click sample buttons, the line under the hero button and the two plan FAQ
entries switch to Spanish or French when the visitor picked that language in the app, or with
`index.html?lang=es` / `?lang=fr` (the link does not change the saved choice; the rest of the
landing is English for now).

## Status

Free to use while the product is before launch. There is no checkout and no account: payments
and licences are not built yet, so nothing is charged. Contact: haha4749@gmail.com.

CoaDesk compares recorded test results with a specification you entered. It is not a laboratory,
not a certification body and not regulatory advice. Sample data on the site is fictional.
