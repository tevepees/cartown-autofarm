# Scene Graph Reference

The game runs Flash SWF content via Ruffle on an HTML5 canvas. Everything the bot knows comes from the **live scene graph**, never from pixel coordinates.

## Runtime access

```js
// global entry point exposed by Ruffle
const stage = window.flashPlayer.stage;
const root  = stage.root;          // Flash display object tree
```

## Coordinate math (CSS ↔ Flash stage)

The canvas is scaled; scene-graph coordinates are in Flash stage units, not CSS pixels:

```js
const { offsetX, offsetY, scaleX, scaleY } = window.flashPlayer.layout;
const stageX = (cssX - offsetX) / scaleX;
const stageY = (cssY - offsetY) / scaleY;
```

## Key classes

| Class | Where | What matters |
|---|---|---|
| `WorkBayFloorObj` | garage floor | `_carSprite` (null = empty bay), `_centroid` (click point), `_stateType` (bay state) |
| `CarSprite` | inside bay | car being worked on |
| `WorkBayTaskSprite` | job popup | job card: name text + `TextButton` "Start" |
| `PopupContainer` | global | current popup; close via its `PopupCloseButtonDecorator` child |
| `TextButton` | popups/HUD | clickable buttons (`_label` text) |
| `CarRestorationBuildConstructionPopup` | restoration | challenge progress + "Buy All" parts |

## Finding objects

Walk the display tree recursively and match by class name:

```js
function walk(node, cls, out = []) {
  if (node.constructor?.name === cls) out.push(node);
  for (let i = 0; i < node.numChildren; i++) walk(node.getChildAt(i), cls, out);
  return out;
}
const bays = walk(root, "WorkBayFloorObj");
```

## Bay states (`_stateType`)

| State | Meaning | Bot action |
|---|---|---|
| 0 | idle / empty | click → job popup → press "Start" on chosen job |
| 1 | job running | skip |
| 2 | restoration in progress | skip (human decision territory) |
| 3 | job finished | click → auto-collect (no popup) |
| 4 | finished + bonus ready | click → auto-collect |

**Auto-collect:** clicking a finished bay collects the reward directly — no popup, no "Collect" button press needed.

## Dispatching clicks (critical)

DOM synthetic `MouseEvent`s do **not** reach Flash display objects (Ruffle listens at the canvas level). Dispatch a real AS3 event onto the node instead:

```js
const ME = getDefinitionByName("flash.events.MouseEvent");
const cen = bay._centroid;            // stage-space click point
bay.dispatchEvent(new ME(ME.MOUSE_DOWN, true, false, cen.x, cen.y));
bay.dispatchEvent(new ME(ME.MOUSE_UP,   true, false, cen.x, cen.y));
bay.dispatchEvent(new ME(ME.CLICK,      true, false, cen.x, cen.y));
```

`Input.dispatchMouseEvent` (CDP) does work for HTML UI, but only because Ruffle relays real browser events — for scene-graph nodes, AS3 dispatch is the reliable path.

## Reading game state

Money and HUD text live in `TextField`s. Safest read: walk the tree, collect `TextField.text` values, filter numerics:

```js
const texts = walk(root, "TextField").map(t => t.text).filter(s => /^\d[\d,.]*$/.test(s));
```

XP is rendered as a progress-bar overlay, not a plain counter — read it from a screenshot instead.
