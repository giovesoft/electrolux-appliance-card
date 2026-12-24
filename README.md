# Electrolux Appliance Card

[![Marketplace Default](https://img.shields.io/badge/Marketplace-Default-41BDF5?logo=homeassistantcommunitystore&logoColor=white)](https://my.home-assistant.io/redirect/hacs_repository/?owner=giovesoft&repository=electrolux-appliance-card&category=plugin)
[![Validate](https://github.com/giovesoft/electrolux-appliance-card/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/giovesoft/electrolux-appliance-card/actions/workflows/validate.yml)

Your Electrolux appliances, live on your Home Assistant dashboard.

This Lovelace card turns the data from Home Assistant's official
[Electrolux integration](https://www.home-assistant.io/integrations/electrolux/) into a picture of your appliance
that follows what it's doing: the laundry tumbles behind the washer's glass, the oven glows while it heats, the pans
show up on the hob, the hood pulls the steam up the chimney, the robot vacuum drives around its dock. Next to the
picture you get the buttons and menus to control it.

It works with all the brands of the Electrolux group: **Electrolux**, **AEG**, **Frigidaire** and **+Home**, and with
every kind of appliance the integration supports:

| Laundry | Kitchen | Air | Cleaning |
| --- | --- | --- | --- |
| washing machine, washer-dryer, tumble dryer | dishwasher, oven, hob, cooker hood, fridge freezer | air conditioner, air purifier, dehumidifier | robot vacuum |

| On a light theme | On a dark theme |
| --- | --- |
| ![All the cards on a white background](images/preview-white.png) | ![All the cards on a black background](images/preview-black.png) |

## Highlights

- **A drawing of the real thing.** Each appliance is drawn after Electrolux's current models and shows its live
  state: countdown on the display, progress ring round the door, glowing oven, hot zones, open doors, airflow,
  battery ring. White, graphite or black finish.
- **Control it from the dashboard.** Start, pause, stop, lights, child lock, power, target temperature and
  humidity. A button only appears when the appliance will accept it, and Stop asks before it cancels a programme.
- **Menus for the settings.** Programme, temperature and spin, oven programme and temperature, fridge and freezer
  temperature, hood fan level, air conditioner mode and fan, suction power and more.
- **Neat on any dashboard.** Every card has the same layout and the same height, whatever the appliance and
  whatever it's doing, and it follows your light or dark theme.
- **Speaks your language.** States, programmes and modes come from Home Assistant's own translations. The card's
  labels are in English, German and Italian.
- **Every Electrolux group brand.** Electrolux, AEG, Frigidaire and +Home appliances all work.
- **Zero setup.** No entity lists to fill in: the card finds your appliance through the integration.

## Requirements

- Home Assistant with the [Electrolux integration](https://www.home-assistant.io/integrations/electrolux/) set up
  and your appliances added. Appliances of every Electrolux group brand (Electrolux, AEG, Frigidaire, +Home) work
  the same way.
- For washers, dryers and dishwashers, the **Time left** sensor enabled (see below). The other appliances need
  nothing else.

### Enable the timing sensors

The integration creates three timing sensors but leaves them **disabled**:

| Sensor | Needed? | What the card does with it |
| --- | --- | --- |
| Time left | **Yes** | countdown on the display, progress ring |
| Start at | Recommended | exact progress ring, start time of a delayed start |
| End at | Recommended | exact end time |

To enable one: **Settings → Devices & services → Electrolux**, open your appliance, click the sensor, then
**⚙ → Enabled**. Home Assistant needs a few seconds to start reporting it.

## Installation

### With the Marketplace

From Home Assistant 2026.12, HACS is called **Marketplace**. On older versions, read *HACS* wherever this
section says *Marketplace*.

1. Open **Marketplace** and search for **Electrolux Appliance Card**.
2. Download it and refresh the browser.

Or open it in the Marketplace straight away:

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=giovesoft&repository=electrolux-appliance-card&category=plugin)

### Without the Marketplace

1. Download `electrolux-appliance-card.js` from this repository and put it in your `config/www/` folder.
2. Go to **Settings → Dashboards → ⋮ → Resources** and add `/local/electrolux-appliance-card.js?v=1.4.14`
   as a **JavaScript module**.
3. Refresh the browser. Change the `?v=` number whenever you replace the file, so the browser loads the new one.

## Using the card

Pick **Electrolux appliance** in the dashboard's card picker, or paste this into a manual card:

```yaml
type: custom:electrolux-appliance-card
appliance: washer
```

Set `appliance` to the kind of appliance you want to show:

| `appliance` | Shows |
| --- | --- |
| `washer` | washing machine, or washer-dryer |
| `dryer` | tumble dryer (a washer-dryer when there's no separate dryer) |
| `dishwasher` | dishwasher |
| `oven` | oven (one cavity of an oven with two, see `cavity`) |
| `hob` | hob |
| `hood` | cooker hood |
| `fridge` | fridge freezer |
| `air_conditioner` | air conditioner |
| `air_purifier` | air purifier |
| `dehumidifier` | dehumidifier |
| `vacuum` | robot vacuum |

The card looks through the Electrolux integration and takes the first appliance of that kind. Got two of the same
kind? In the card editor, pick one in the **Appliance** menu: it lists only the appliances of the chosen type, by
area and name. The editor saves it as `device` (the appliance's device id). In YAML you can instead use `entity`
with **any** of that appliance's entities, as in older versions:

```yaml
type: custom:electrolux-appliance-card
appliance: washer
entity: sensor.laundry_room_washer_appliance_state
name: Laundry room
colour: "#7bd88f"
finish: graphite
```

### Connection and remote control

Every card shows two small icons next to the status, in the top right corner. Hover over them for the details.

| Icon | Meaning |
| --- | --- |
| Wi-Fi, green | the appliance is connected |
| Wi-Fi crossed out, red | the appliance is offline |
| Remote, green | remote control enabled: every command works |
| Remote, amber | remote control partly enabled (*not safety relevant enabled*): the hob and hood accept commands, the others don't |
| Remote crossed out, grey | remote control disabled: enable it on the appliance |
| Remote crossed out, red | remote control temporarily locked |

The remote control icon shows only on appliances that report it, and not while they're offline. Robot vacuums,
fridges and air appliances have no remote control setting, so they show only the Wi-Fi icon.

### Waiting for the appliance

Commands go through the Electrolux cloud, so an appliance can take a while to report a change: some take a minute.

When the card can tell what a command will change, it shows the new value at once, like the Electrolux app does.
This covers power, light, child lock, modes, speed, fan, target temperature and humidity, and the menus' values. The
card shows a value early only if the appliance lists it as allowed. While the change is unconfirmed, a pulsing cloud icon
next to the status says so (hover it for the text), and the menu or button you used pulses gently. The appliance's
reported state replaces the shown value once it arrives. If the command fails, the card goes back to what the
appliance last reported. It does the same after 2 minutes without a report, and says so.

Starting, pausing or stopping a cycle depends on the appliance (the door, a delayed start, remote control), so the
card doesn't guess those. The button pulses until the appliance reports the change, or for up to 30 seconds.

### Lining cards up

Every card has the same layout: a row of buttons, a row of menus, then the picture with an info panel. Cards of
the same width are therefore always the same height, and a card doesn't grow or shrink when its state changes, so
your appliances sit neatly side by side in a grid, a horizontal stack or a sections view. The cards read best from
about 280 px wide.

```yaml
type: grid
columns: 4
square: false
cards:
  - type: custom:electrolux-appliance-card
    appliance: washer
  - type: custom:electrolux-appliance-card
    appliance: dryer
  - type: custom:electrolux-appliance-card
    appliance: dishwasher
  - type: custom:electrolux-appliance-card
    appliance: oven
```

### Options

Every option can be set in the dashboard's visual editor or in YAML.

| Option | Default | Description |
| --- | --- | --- |
| `appliance` | `washer` | which kind of appliance to look for and draw (see the table above) |
| `device` | auto | the appliance to show (its device id): the editor's **Appliance** menu sets it |
| `entity` | auto | instead of `device`: any entity of the appliance to show |
| `name` | the appliance type | title at the top of the card; left out, the translated appliance type followed by the device's name in Home Assistant |
| `colour` | one per type | accent colour of the ring, the lights, the airflow and the buttons |
| `finish` | `white` | colour of the appliance: `white`, `graphite` or `black` (the hob is always black glass; with `white`, a Pure i9 keeps its dark copper) |
| `design` | `auto` | robot vacuums only: `round` or `triangle` to override the automatic choice |
| `cavity` | `auto` | ovens with two cavities only: `upper` or `bottom` |
| `max_width` | `440px` | largest width of the drawing |
| `language` | `auto` | `auto` (Home Assistant's language), `en`, `de` or `it` |
| `selects` | `true` | set to `false` to hide the menus |
| `images` | — | washer and dryer only: folder with your own `washer.svg` and `dryer.svg` (600 × 850, door centre at 50 % / 41 %) and `laundry-drum.webp` |

### Theming

The card follows your Home Assistant theme: with a light theme it's light, with a dark theme it's dark (see the
pictures at the top), and it switches by itself when the theme does. Background, text, border, corners and shadow
come from the theme's card settings; buttons, menus and status pills are tinted to read well on both. The rooms
behind the hob, hood, air appliances and robot vacuum are white on a light theme and dark on a dark one.
The appliances' displays and the info panel stay dark, like the real control panels.

To change the look from your theme or from card-mod:

- `--electrolux-card-bg`: card background, if you want it different from your other cards
- `--electrolux-font`: font family

![Washer and dryer in the black finish](images/black.png)

## Washers and dryers

![A washer spinning and a dryer cooling down](images/running.png)

The card shows the state and the phase (pre-wash, wash, rinse, spin, drying, cooldown, anti-crease…), the time
left on the display, the progress round the door, the end time, the programme, the temperature and the spin speed.
The door icon locks during a cycle and turns amber when the door is open. Programme, temperature and spin can be
chosen from the menus before pressing Start.

![A washer ready to start, with programme, temperature and spin menus](images/ready.png)

The buttons follow the rules of the Electrolux integration, so a button never shows up just to fail. The same rules
apply to the dishwasher.

| State | Buttons | Menus |
| --- | --- | --- |
| Ready to start | Start | programme, temperature, spin |
| On (idle) | Start | programme |
| Delayed start | Pause | — |
| Running | Pause | — |
| Paused | Resume, Stop | — |

- **Remote control must be enabled on the machine.** The integration refuses commands otherwise, so the card
  hides the controls and tells you why. *Not safety relevant enabled* is not enough.
- **Stop works only while paused.** To cancel a running cycle, pause it first.
- The integration doesn't have a power switch, so the card has no Off button.

## Kitchen and air appliances

Each type has its own drawing, buttons and menus. The info panel at the bottom sums up the state.

| `appliance` | Drawing | Buttons | Menus | Info panel |
| --- | --- | --- | --- | --- |
| `dishwasher` | countdown on the display and a light on the floor while it runs; the racks show when the door is open | Start, Pause, Resume, Stop | programme | programme, end time, door |
| `oven` | current temperature, target and time left on the display; the cavity glows while it heats and lights up with the lamp | Start / Resume, Stop, Light | programme, temperature | programme, current → target temperature, end time, food probe or door |
| `hob` | the glass top from above: a pan on each zone that detects one, a red glow and an *H* for residual heat | Child lock | hood fan, hood mode (hob-to-hood) | state, zones in use, residual heat, hood fan |
| `hood` | the hood over the hob: the fan pulls the steam up the chimney, the lamp lights the worktop in its colour temperature; brightness and colour temperature on the hood's display | Light, Fan off | fan level | state, fan, light (brightness and colour temperature), charcoal filter |
| `fridge` | the temperature of every compartment (fridge, freezer, extra cavity, ice maker) on the door; an open door shows the inside | — (the temperatures are shown in their place) | fridge and freezer temperature | each compartment, filters, doors |
| `air_conditioner` | wall unit with the target and room temperature; the air flows in the colour of the mode | Turn on / off, − and + | mode, fan | room and target temperature, mode, fan |
| `air_purifier` | tower whose light ring shows the air quality (PM2.5: green, amber, red) | Turn on / off | mode, speed (in manual mode) | PM2.5, PM10, PM1 or TVOC, mode and speed |
| `dehumidifier` | the room's humidity on the display | Turn on / off, − and + (target humidity) | mode, fan speed | humidity, target, mode, fan |

- **Remote control.** Dishwasher and oven commands need remote control *enabled* on the appliance, like the
  washers. Hob and hood also accept *not safety relevant enabled*. Lights, fridge temperatures and the air
  appliances don't need it.
- **Stop asks first** on the dishwasher and the oven, because it cancels the programme.
- **Ovens with two cavities** (upper and bottom oven): the card shows the upper one; add a second card with
  `cavity: bottom` for the other.

## Robot vacuums

![A round robot and a Pure i9 cleaning](images/vacuum.png)

The card shows the robot from above, in front of its charging dock. The ring around it is the **battery**: it turns
green while the robot charges and red below 20 %. While the robot cleans it drives around, its side brushes spin and
the laser turret sweeps; the floor shows the strips it has cleaned.

**Which robot is drawn.** The **Pure i9** and **Pure i8** get their rounded-triangle shape, with the brush roll along
the flat front and the 3D-vision camera. Every other model gets the round body with the laser turret and side brushes.
The card recognises the Pure family from the device's model or name (for example `i92`), or from its suction modes:
only that family has *Silent / Smart / Power*. If the guess is wrong, set `design: round` or `design: triangle`.

| Robot state | Buttons |
| --- | --- |
| Docked, idle or error | Clean, and Dock when it's not docked |
| Cleaning | Pause, Stop, Dock |
| Paused | Resume, Stop, Dock |
| Returning to dock | Pause, Stop |

Each button only appears if the robot supports that command. The **Suction** menu lists the modes your robot
supports and changes it straight away.

**Clean one or more rooms.** Next to *Suction*, a **Room** menu lists the rooms the robot can clean on its own. Tick
the ones you want and press *Clean 2 rooms*: they're sent together, in the order you ticked them, as one cleaning
(Home Assistant's `vacuum.clean_area`); the robot may choose its own route. If the robot has more than one map, pick
rooms of the same map: the integration cleans one map at a time and skips the others. The menu shows when the robot is
docked, idle, paused or returning, if it supports cleaning by room. It lists only the rooms you've matched to Home
Assistant areas: on the robot's entity, open **Settings** and map its rooms to your areas. No areas mapped, no menu.

**Current room.** If the robot reports the room it is cleaning (an attribute such as `current_room` or a room
sensor), the card shows it in a badge over the drawing and in the info panel. The Electrolux integration doesn't
report it today, so for now nothing is shown.

## What the card reads

Everything comes from the Electrolux integration. The card finds the entities by device and translation key, not
by their IDs, so it doesn't matter what your appliance is called or which language Home Assistant uses.

| Domain | Entities |
| --- | --- |
| `sensor` | appliance state, cycle phase, remote control, time left, start at, end at, running time, oven and food probe temperature, residual heat, filters, battery, PM and TVOC |
| `binary_sensor` | door, connection state, food probe, pot detected, charcoal filter |
| `button` | start, pause, resume, stop |
| `select` | programme, temperature, spin speed, hood fan level, hood mode, dehumidifier fan speed |
| `number` | oven, fridge and freezer target temperature |
| `light` | oven cavity light, hood light |
| `switch` | hob child lock |
| `vacuum`, `climate`, `fan`, `humidifier` | robot vacuum, air conditioner, air purifier, dehumidifier |

## Troubleshooting

**The display shows `--:--`.**
Time left is disabled. Enable it as described in [Requirements](#enable-the-timing-sensors).

**There are no buttons or menus.**
Switch on remote control on the appliance. On washers, dryers and dishwashers the menus also hide while a cycle
is under way.

**The card says *Off* and shows dashes everywhere.**
It didn't find an appliance of that kind. Check that the Electrolux integration lists it, or pick it in the **Appliance** menu.

**The ring starts from the beginning after reloading the page.**
Without Start at and End at, the card estimates the progress from the longest time left it has seen, and a new
browser starts from scratch. Enable both sensors for an exact ring.

**Something else is wrong.**
[Open an issue](https://github.com/giovesoft/electrolux-appliance-card/issues/new/choose) with your appliance's
model and a screenshot of its entities from **Developer tools → States**.

## Credits and licence

Released under the [MIT licence](LICENSE). The card started from an appliance card by
[My Media Build](https://mymediabuild.uk), also MIT.

This is a community project. It is not affiliated with, endorsed by or supported by Electrolux.
