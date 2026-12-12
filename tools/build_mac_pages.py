#!/usr/bin/env python3
"""Generate the Mac app pages from tools/mac_apps.json.

    python3 tools/build_mac_pages.py

Writes <slug>/index.html and <slug>/privacy/index.html for every app whose
"generate" is true (Audiobook AI keeps its hand-made page), and mac/index.html,
the catalog of every app marked "live". Edit the JSON, not the HTML.
"""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "tools" / "mac_apps.json").read_text())
AA = DATA["all_access"]
import hashlib
CSS_V = hashlib.sha1((ROOT / "assets" / "mac.css").read_bytes()).hexdigest()[:8]
EDU = DATA["education_discount_percent"]
e = html.escape


def head(title, description, accent, path):
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(description)}">
<link rel="canonical" href="https://sottoapps.com/{path}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<link rel="stylesheet" href="/assets/mac.css?v={CSS_V}">
<style>:root{{--accent:{accent}}}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div class="wrap">
<nav class="top" aria-label="Site">
  <a class="brand" href="/">sottoapps<span>.</span></a>
  <span><a href="/mac/">Mac apps</a> &nbsp;·&nbsp; <a href="/support/">Support</a></span>
</nav>
</div>
"""


def foot(app=None):
    links = []
    if app:
        links += [f'<a href="/{app["slug"]}/privacy/">Privacy</a>',
                  f'<a href="/support/?app={app["slug"]}">Support</a>',
                  f'<a href="https://github.com/kratley31/sotto-releases/releases/tag/{app["release_tag"]}">All versions</a>']
    links += ['<a href="/mac/">Mac apps</a>', '<a href="/accessibility.html">Accessibility</a>', '<a href="/">Sottoapps</a>']
    return f"""<footer><div class="wrap foot"><span>© Sottoapps</span><nav aria-label="Footer">{"".join(links)}</nav></div></footer>
</body>
</html>
"""


def app_page(a):
    price = a["price"]
    title = f'{a["name"]} for Mac — {a["tagline"]}'
    feats = "\n".join(f'<div class="feature"><h3>{e(f["title"])}</h3><p>{e(f["text"])}</p></div>' for f in a["features"])
    lede = "\n".join(f'<p class="lede">{e(p)}</p>' for p in a["description"])
    shot = (f'<figure class="shot"><img src="{e(a["screenshot"])}" alt="{e(a["screenshot_alt"])}" '
            f'width="{a.get("screenshot_size", [1600, 1000])[0]}" height="{a.get("screenshot_size", [1600, 1000])[1]}"></figure>') if a.get("screenshot") else ""
    priv = "\n".join(f"<li>{e(p)}</li>" for p in a["privacy"])
    included = "\n".join(f"<li>{e(x)}</li>" for x in [
        f"One license covers {DATA['activations']} Macs",
        f"{a['trial_days']}-day free trial with every feature" if a.get("trial_days") else "Free trial",
        "Pay once: no subscription, no account",
        "Free updates for every 1.x version",
    ] + a.get("extra_included", []))
    return head(title, a["summary"], a["accent"], a["slug"] + "/") + f"""
<main id="main" class="wrap">
  <div class="hero">
    <p class="eyebrow">{e(a["category"])} · Mac</p>
    <h1>{e(a["name"])}<span class="m">.</span></h1>
    <p class="tagline">{e(a["tagline"])}</p>
    {lede}
    <div class="cta">
      <a class="btn btn--primary" href="{e(a["download_url"])}">Download free trial</a>
      <a class="btn btn--ghost" href="{e(a["checkout_url"])}">Buy — {e(price)}</a>
    </div>
    <p class="facts">{e(a["requirements"])} · {DATA["activations"]} Macs per license · Students and teachers save {EDU}%</p>
  </div>
  {shot}
  <section aria-labelledby="what">
    <h2 id="what">{e(a["features_heading"])}</h2>
    <div class="features">
{feats}
    </div>
  </section>
  <section aria-labelledby="buy" id="pricing">
    <h2 id="buy">Try it free. Buy it once.</h2>
    <div class="pricing">
      <div class="price-card">
        <span class="label">{e(a["name"])} license</span>
        <div class="price"><b>{e(price)}</b><span>one time</span></div>
        <ul>
{included}
        </ul>
        <a class="btn btn--primary" href="{e(a["checkout_url"])}">Buy {e(a["name"])} — {e(price)}</a>
      </div>
      <div class="deals">
        <div class="deal">
          <h3>Every app, {AA["price"]}</h3>
          <p>All-Access gets you a license for every Sottoapps Mac app, and every one we release later, for one price. {DATA["activations"]} Macs each.</p>
          <a href="{e(AA["checkout_url"])}">Get All-Access — {e(AA["price"])} →</a>
        </div>
        <div class="deal">
          <h3>Students and teachers: {EDU}% off</h3>
          <p>Tell us your school and we’ll send a code for {EDU}% off. Writing from your school email gets it to you fastest.</p>
          <a href="/support/?app={a["slug"]}&amp;type=edu">Ask for the education discount →</a>
        </div>
        <div class="deal">
          <h3>Special pricing</h3>
          <p>Licenses for a team, a firm, a school or a nonprofit, or another arrangement? We’re glad to work something out.</p>
          <a href="/support/?app={a["slug"]}&amp;type=pricing">Ask about special pricing →</a>
        </div>
        <div class="deal">
          <h3>Already bought it?</h3>
          <p>Your license key is in the receipt email from Polar, our reseller. Paste it into {e(a.get("license_where", a["name"] + " ▸ Settings"))}{"" if a.get("license_where","").endswith("…") else "."} Moving to a new Mac? Deactivate the old one there first, or from your Polar customer portal.</p>
          <a href="/support/?app={a["slug"]}">Get help →</a>
        </div>
      </div>
    </div>
  </section>
  <section aria-labelledby="priv" class="privacy">
    <h2 id="priv">Private by default.</h2>
    <ul>
{priv}
    </ul>
    <p class="facts"><a href="/{a["slug"]}/privacy/">Read the full privacy policy</a></p>
  </section>
</main>
""" + foot(a)


def updates_item(a):
    """How the app learns about updates: Sparkle (automatic, optional) or a manual Check for Updates."""
    if a.get("updates") == "sparkle":
        return (f'    <li><strong>Updates.</strong> If you allow automatic update checks, {e(a["name"])} downloads a small list of '
                'versions from sottoapps.com and, when you choose to install one, the update itself from GitHub. These '
                'requests carry your Mac’s macOS version, as any download does, and nothing about your files.</li>')
    return (f'    <li><strong>Updates.</strong> Only when you choose Check for Updates, {e(a["name"])} reads a small version '
            'file from sottoapps.com. New versions download from the app’s web page, in your browser.</li>')


def privacy_page(a):
    items = "\n".join(f"<li>{e(p)}</li>" for p in a["privacy"])
    return head(f'{a["name"]} — Privacy policy', f'How {a["name"]} handles your data.', a["accent"],
                a["slug"] + "/privacy/") + f"""
<main id="main" class="wrap prose">
  <div class="hero">
    <p class="eyebrow">{e(a["name"])} · Privacy policy</p>
    <h1>Privacy<span class="m">.</span></h1>
    <p class="facts">Last updated {e(DATA["privacy_updated"])}</p>
  </div>
  <h3>The short version</h3>
  <p>{e(a["name"])} works on your Mac. It has no analytics, no advertising and no tracking, and Sottoapps never receives your files or what you do with them.</p>
  <h3>What stays on your Mac</h3>
  <ul>
{items}
  </ul>
  <h3>The only connections it makes</h3>
  <ul>
    <li><strong>License check.</strong> When you activate, and about once a week after that, {e(a["name"])} sends your license key, a random activation ID and your Mac’s name to Polar (polar.sh), the reseller that processed your purchase, to confirm the license is valid. Nothing else is sent. During the free trial no license check is made.</li>
{updates_item(a)}
{"".join(f"    <li>{e(x)}</li>" + chr(10) for x in a.get("privacy_connections", []) if not (a.get("updates") != "sparkle" and x.startswith("Update check:")))}  </ul>
  <h3>Purchases</h3>
  <p>Payments are handled by Polar Software, Inc., our merchant of record, under <a href="https://polar.sh/legal/privacy-policy">its privacy policy</a>. We see your name, email address, country and what you bought, so we can support your license. We never see your card details.</p>
  <h3>Contact</h3>
  <p>Questions about privacy: <a href="mailto:info@sottoapps.com">info@sottoapps.com</a> or the <a href="/support/?app={a["slug"]}">support form</a>.</p>
</main>
""" + foot(a)


def catalog():
    cards = []
    for a in DATA["apps"]:
        if not a.get("live"):
            continue
        cards.append(f"""<a class="card" style="--c:{a["accent"]}" href="/{a["slug"]}/">
  <span class="cat">{e(a["category"])}</span>
  <h2>{e(a["name"])}<span class="m">.</span></h2>
  <p>{e(a["summary"])}</p>
  <span class="meta">{e(a["price"])} · {e(a.get("trial_label") or f'free {a.get("trial_days", 14)}-day trial')} →</span>
</a>""")
    return head("Mac apps — Sottoapps", "Careful, private Mac apps. Try any of them free; buy once, use on two Macs.",
                "#E39B63", "mac/") + f"""
<main id="main" class="wrap">
  <div class="hero">
    <p class="eyebrow">Sottoapps for Mac</p>
    <h1>Mac apps<span class="m">.</span></h1>
    <p class="tagline">Small, private tools that do one job well. Try any of them free; buy once and use it on two Macs.</p>
    <p class="facts">Students and teachers save {EDU}% · <a href="/support/?type=edu">ask for a code</a> &nbsp;·&nbsp; Teams, firms and schools: <a href="/support/?type=pricing">special pricing</a></p>
  </div>
  <a class="allaccess" href="{e(AA["checkout_url"])}">
    <span class="cat">All-Access</span>
    <h2>Every app, now and later<span class="m">.</span> {e(AA["price"])}</h2>
    <p>One purchase, a license for every Sottoapps Mac app, including every app we release from here on. {DATA["activations"]} Macs each. Students and teachers save {EDU}% here too.</p>
    <span class="meta">Get All-Access →</span>
  </a>
  <div class="catalog">
{chr(10).join(cards)}
  </div>
</main>
""" + foot()


def home_strip():
    """The Mac apps strip on the home page, between the MAC-APPS markers."""
    live = [a for a in DATA["apps"] if a.get("live")]
    items = "".join(f'<li><a href="/{a["slug"]}/">{e(a["name"])} <small>{e(a["price"])}</small></a></li>' for a in live)
    block = f"""<!-- MAC-APPS:START (generated by tools/build_mac_pages.py) -->
    <section class="macstrip" aria-labelledby="macapps">
      <h2 id="macapps"><a href="/mac/">Mac apps →</a></h2>
      <p>Private tools for your Mac. Try any of them free, buy once, use it on two Macs.</p>
      <ul>{items}</ul>
      <p class="note"><b>All-Access, {e(AA["price"])}:</b> every Mac app, now and later. <a href="{e(AA["checkout_url"])}">Get it →</a></p>
      <p class="note">Students and teachers save {EDU}% (<a href="/support/?type=edu">ask for a code</a>) · Teams, firms and schools: <a href="/support/?type=pricing">special pricing</a></p>
    </section>
    <!-- MAC-APPS:END -->"""
    path = ROOT / "index.html"
    s = path.read_text()
    start = s.index("<!-- MAC-APPS:START")
    end = s.index("<!-- MAC-APPS:END -->") + len("<!-- MAC-APPS:END -->")
    path.write_text(s[:start] + block + s[end:])
    print("updated index.html")


def main():
    for a in DATA["apps"]:
        if not a.get("generate"):
            continue
        (ROOT / a["slug"] / "privacy").mkdir(parents=True, exist_ok=True)
        (ROOT / a["slug"] / "index.html").write_text(app_page(a))
        (ROOT / a["slug"] / "privacy" / "index.html").write_text(privacy_page(a))
        print("wrote", a["slug"])
    (ROOT / "mac").mkdir(exist_ok=True)
    (ROOT / "mac" / "index.html").write_text(catalog())
    print("wrote mac/")
    home_strip()


if __name__ == "__main__":
    main()
