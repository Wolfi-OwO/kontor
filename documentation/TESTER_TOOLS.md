# Getting about 100 outsiders to say "would I use this, and why"

Checked 2026-12-17. Prices and features come from vendor and comparison blogs, which are biased: treat them as assumptions until you open the pricing page.

| Tool | Fits the question | Cost (as reported) | Claude Code |
|---|---|---|---|
| PickFu | Best: panel picks and writes why, from about $1 per response | pay per poll | no MCP found |
| Lyssna | Good: surveys, preference, five-second and first-click tests; free plan only for your own participants (15 responses) | paid panel extra | MCP server, OAuth |
| Maze | Task success and click paths; strongest with Figma prototypes | free plan: one study a month | MCP server |
| UserTesting | Recorded think-aloud sessions | custom, highest | MCP server (open beta) |

## What we use
- **Free, built in:** the Feedback link in every footer (v0.7.0). Anonymous yes or no plus a reason; the owner reads the answers under System, Feedback. Share the demo link with testers.
- **Registered in Claude Code:** the Lyssna MCP server (`claude mcp add --scope user --transport http lyssna https://mcp.lyssna.com/mcp`). It needs a one-time sign-in: run `/mcp`, choose lyssna, Authenticate.

## Caveat
Stated intent from a panel is a weak predictor of real adoption. A paid panel is a spending decision and is not started without your approval.
