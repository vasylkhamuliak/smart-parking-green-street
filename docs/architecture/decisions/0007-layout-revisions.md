# 0007: Preserve the layout where a parking session started

Status: accepted

This extends [0002](0002-yard-as-json.md) and [0003](0003-optimistic-concurrency.md).

An immutable layout row stores geometry for each revision, with the yard row holding the current revision. The editor's
conditional update of the yard and insertion of the revision run in one transaction. The migration starts each existing
yard's revision history at its current revision, preserving its existing revision number and optional version 1 snapshot.

A live parking session references its yard and the exact revision used at recording time. It remains active after a
layout edit, keeps its coordinates or space identity and indicates a need for review through its older revision.
Publishing a plan cannot relabel a car into a different space or imply that it left. Applying a later revision to an
active session requires an explicit reconciliation decision. The original editor snapshot remains available for
import, export and editing and represents authored observations independently of live sessions.
