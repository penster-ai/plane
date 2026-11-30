# Penster fork of Plane

This is Penster's fork of [makeplane/plane](https://github.com/makeplane/plane) (AGPL-3.0). It runs our self-hosted instance at hq.penster.dev.

## Branches

| Branch           | Based on              | Purpose                                                            |
| ---------------- | --------------------- | ------------------------------------------------------------------ |
| `penster/v1.5.1` | upstream tag `v1.5.1` | What we build and deploy. Our patches land here.                   |
| `feat/<name>`    | upstream `preview`    | Clean versions of our changes, opened as PRs to `makeplane/plane`. |

When we upgrade Plane, create `penster/vX.Y.Z` from the new upstream tag and cherry-pick the patches that upstream has not merged yet.

## Images

`.github/workflows/penster-build.yml` builds all six images for linux/amd64 on every push to `penster/**` and pushes them to GHCR:

`ghcr.io/penster-ai/plane-{frontend,admin,space,live,backend,proxy}:<branch-slug>-<shortsha>`

To deploy, set these in `plane-app/plane.env` on the server, then run `ops/apply-customizations.py` and `./setup.sh restart`:

```
DOCKERHUB_USER=ghcr.io/penster-ai
APP_RELEASE=penster-v1.5.1-<shortsha>
```

## Our patches (on top of upstream)

| Patch                                                                                                                                                                                                                                                                                                                                                                                                      | Status upstream |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| CI: `penster-build.yml`, this file                                                                                                                                                                                                                                                                                                                                                                         | fork-only       |
| One-click "Create page / Open page" on modules and work items (`components/pages/entity-page-button.tsx`)                                                                                                                                                                                                                                                                                                  | to propose      |
| Guard: issue link store no longer crashes when links weren't loaded (`link.store.ts`)                                                                                                                                                                                                                                                                                                                      | to propose      |
| "Import .md" on the project pages list: Markdown files become pages (`import-markdown-button.tsx`, `@plane/editor/lib` `convertMarkdownToHTML`)                                                                                                                                                                                                                                                            | to propose      |
| Work item templates: work items labelled `template` show up under "Use template" in the create dialog; copies fields and sub-items (`issue-modal/provider.tsx`, `work-item-templates.ts`, `components/template-select.tsx`)                                                                                                                                                                                | fork-only       |
| Workspace Wiki with nested pages: collapsible "Wiki" section in the sidebar with the page tree (sub-pages, drag-to-move); `/wiki` auto-joins the `WIKI` project (`components/wiki/*`); API `pages-tree/`, `pages/<id>/tree-move/`, child pages retrievable, cycle checks (`app/views/page/tree.py`)                                                                                                        | fork-only       |
| Workspace HRMS: restricted project `HRMS` with its own sidebar section (page tree, "Who can see HRMS" link). Hidden from non-members in the project list and analytics, workspace admins included; nobody can join it on their own, only its admins add people (`plane/penster/restricted.py`, `components/wiki/sidebar-hrms-section.tsx`). Identifiers via `PENSTER_RESTRICTED_PROJECTS` (default `HRMS`) | fork-only       |
| Nested pages in every project: Pages list rows expand to show pages inside (+ to add one); "Pages inside" links at the bottom of each page (`components/pages/sub-pages.tsx`, `list/block.tsx`)                                                                                                                                                                                                            | fork-only       |
| Blank pages are discarded silently: leaving a page you created without typing a title or content deletes it (`components/pages/use-discard-blank-page.ts`; API `pages/<id>/discard-if-empty/` re-checks blank + owner + no sub-pages)                                                                                                                                                                      | fork-only       |
| Page discussion: comments with @mentions, images and reactions at the bottom of every page (Plane's comment UI; `components/pages/page-discussion.tsx`; API `pages/<id>/comments/…` in `plane/penster/`)                                                                                                                                                                                                   | fork-only       |
| Named page versions kept forever ("Save version…", rename), compare a version with the current page, fixed-version public links (`navigation-pane/tab-panels/version-history.tsx`, `version/version-diff.tsx`; API `versions/save/`, `versions/<id>/label/`; `bgtasks/page_version_task.py` never merges into or prunes named versions)                                                                    | fork-only       |
| `plane.penster` Django app: fork-only tables (`penster_page_comments`, `penster_page_version_labels`) with their own migrations, so upstream `db` migrations never conflict                                                                                                                                                                                                                                | fork-only       |
| "Share to web…" in the page menu: public read-only link via the Penster bridge (`modals/share-to-web-modal.tsx`, bridge `/bridge/share/api/*`)                                                                                                                                                                                                                                                             | fork-only       |
| Branding: link previews (Discord, Slack, etc.) show the Penster HQ hero and "Penster HQ \| Let's get shit done!" (`app/root.tsx`, `app/assets/og-image.png`, `core/page-title.tsx`)                                                                                                                                                                                                                        | fork-only       |
| Mermaid diagrams in pages: a `mermaid` code block (or "/Mermaid diagram") renders as a diagram, source hidden until "Edit diagram" (`packages/editor/src/extensions/code/mermaid-diagram.tsx`, `code-block-node-view.tsx`)                                                                                                                                                                                 | fork-only       |
