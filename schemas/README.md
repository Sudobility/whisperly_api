# ShapeShyft endpoint schemas

These files capture the input and output schemas of the two endpoints in the live `localization` ShapeShyft project as of 2026-12-22. Each file records the endpoint name, HTTP method, and model.

When an endpoint schema changes, update its JSON file in the same change so Git shows what changed. The files are snapshots and are safe to diff against the live project.

The `localization` project is shared. This service calls `translate-batch`; `translate-single` is included because it is part of the same project.
