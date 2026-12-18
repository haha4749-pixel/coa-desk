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
| `guides/` | Twelve written guides on COAs and lot release |
| `methodology.html` | Rules R1–R10, rounding, LOQ and unit conventions |
| `privacy.html`, `terms.html`, `refund.html` | Data handling, plain terms and the refund policy |

## Status

Free to use while the product is before launch. There is no checkout and no account: payments
and licences are not built yet, so nothing is charged. Contact: haha4749@gmail.com.

CoaDesk compares recorded test results with a specification you entered. It is not a laboratory,
not a certification body and not regulatory advice. Sample data on the site is fictional.
