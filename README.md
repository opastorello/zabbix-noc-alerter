<h1 align="center">🔔 Zabbix NOC Alerter</h1>

<p align="center">
  A <b>sound alarm and browser notification</b> the moment a <b>new Zabbix problem</b> appears,<br>
  using the browser session you are <b>already logged into</b>. No token, nothing hardcoded.
</p>

<p align="center">
  <b>English</b> ·
  <a href="README.pt.md">Português</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/zabbix-noc-alerter/nlbihmhpbdfhnglclecbaebnfpjbngep"><img alt="Chrome Web Store" src="https://img.shields.io/chrome-web-store/v/nlbihmhpbdfhnglclecbaebnfpjbngep?label=Chrome%20Web%20Store&color=e45959&logo=googlechrome&logoColor=white"></a>
  <a href="https://github.com/opastorello/zabbix-noc-alerter/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/opastorello/zabbix-noc-alerter/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="chrome" src="https://img.shields.io/badge/Chrome-MV3-e45959">
  <img alt="zabbix" src="https://img.shields.io/badge/Zabbix-6.x%20%7C%207.x-red">
  <img alt="i18n" src="https://img.shields.io/badge/i18n-EN%20%7C%20PT%20%7C%20ES-9aa3b2">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-green">
</p>

<p align="center">
  <img src="assets/en/screenshot-1.jpeg" alt="Popup with active Zabbix problems" width="820">
</p>

A dashboard you have to keep staring at is easy to miss. This extension turns a new
Zabbix problem into something you cannot ignore: a sound and a desktop notification,
right in your browser, while you work on anything else.

## Features

- 🛰️ **Multi-instance:** watch up to 8 independent Zabbix servers at once, each with its own URL and authentication; every problem is badged with its instance.
- 🔑 **Three auth modes per instance:** browser session (no credentials), API token, or username and password (the extension logs in and renews the session by itself).
- 🔊 **Per-severity sound** with volume and a test button.
- 🔁 **Re-alarm** (sound and notification) while a problem is unacknowledged, until you ack it or mute.
- 🔕 **Timed mute:** 15 min, 1 h, 4 h, until the end of your shift or until you unmute; a timed mute turns itself back on and tells you.
- 👁️ **Blind-spot alert:** warns when the extension stops seeing an instance (session lost, invalid token, Zabbix down, no network), because a Zabbix you cannot see looks exactly like a quiet one.
- 📅 **Alert only during working hours:** reads the Working time from your Zabbix server and stays silent outside it (list and badge keep updating).
- 🎦 **Meeting mode (Google Meet):** silences sounds and/or notifications while you are in a Meet call.
- 🛠️ **Maintenance-aware:** problems in a maintenance window get an MNT tag and stay silent (or hide them).
- 🔍 **Live filter** in the popup by host, problem name or tag, or by clicking a severity or a tag chip; **sort** (severity, age, newest, host) and **group by host or instance**; problems that appeared since you last looked are tagged NEW.
- 💤 **Snooze a single problem** (15 min to 4 h) without the global mute; it re-alerts when the snooze ends.
- 🖥️ **Shows the host** (and the instance, when you watch more than one), the trigger's **operational data** ("CPU 97%") and its **tags** in the list; the host and the operational data also go in the notification.
- 🎛️ **Choose what is shown:** how many tags per problem, the tag name (full, shortened or value only) and which tags come first, the same settings as the Problems page in Zabbix; operational data on its own line, with the name or hidden; the ACK message, the SNZ/ACK buttons and the severity counters on or off (counters below the minimum severity hide themselves); a compact one-line mode; and whether notifications carry the value and the buttons.
- ✅ **Acknowledge or snooze straight from the notification** (ACK / Snooze 15 min buttons), or from the popup with a message; see any existing ack.
- 🟢 **Resolved notification** when a problem recovers.
- 🖱️ **Click a problem** to open the exact event in Zabbix.
- 🔎 **Filters:** minimum severity, max age, **host groups**, **tags**, exclude by text, hide suppressed/acked/in-maintenance; optional "unseen" badge.
- 💾 **Backup:** export and import settings as JSON (instance tokens and passwords are never exported).
- 🌐 **Languages:** English, Português, Español, picked automatically from your browser.
- 🔒 **Nothing hardcoded:** the Zabbix URLs (and credentials) live only in the options.

## Install

### From the Chrome Web Store (recommended)

[**Install Zabbix NOC Alerter**](https://chromewebstore.google.com/detail/zabbix-noc-alerter/nlbihmhpbdfhnglclecbaebnfpjbngep) - one click, with automatic updates. Then open the extension **options**, add a Zabbix instance, and keep a Zabbix tab logged in. That is all.

### From source (unpacked)

1. Download the latest [release](https://github.com/opastorello/zabbix-noc-alerter/releases/latest) and unzip it (or clone this repo).
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the folder.
3. Open the extension **options** and add a Zabbix instance (URL and how to authenticate).
4. If you picked the browser-session mode, keep a Zabbix tab logged in. That is all.

## How it works

The extension polls the Zabbix API for active problems; a new one plays a sound and
raises a notification. Each instance authenticates in one of three ways, chosen in
the options:

- **No authentication (browser session):** reads the session cookie of the Zabbix tab you are already logged into. Nothing to configure; just keep a logged-in tab.
- **API token:** a token generated in Zabbix (User > API tokens). Works with no Zabbix tab open and survives frontend logouts.
- **Username and password:** the extension logs into the API (`user.login`) and renews the session by itself when it expires.

**Compatibility:** tested on Zabbix 6.0 to 8.0 LTS (frontend session, API token, username/password and all API calls work).

## Privacy

Talks only to **your Zabbix** (the URL you set) and reads its session cookie locally.
Credentials (token or username/password) are stored only in your browser and never
exported. No analytics, no telemetry, no embedded URL or credential.

## Screenshots

<p align="center">
  <img src="assets/en/screenshot-2.jpeg" alt="Desktop notifications" width="820">
  <br><br>
  <img src="assets/en/screenshot-3.jpeg" alt="Options and filters" width="820">
  <br><br>
  <img src="assets/en/screenshot-4.jpeg" alt="Private by design" width="820">
</p>

## Contributing

Issues and pull requests are welcome, especially new translations. See
[CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Nicolas Pastorello ([@opastorello](https://github.com/opastorello))
