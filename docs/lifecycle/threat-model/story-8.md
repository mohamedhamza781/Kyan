# Threat model — story 8: Event-Driven Interactive Workflow Engine

What we protect: Workflow execution integrity, scheduled task queues, and deterministic non-AI execution.

| Threat (STRIDE)        | How it could happen here                                           | Control                                                               | Test or check                              |
| :--------------------- | :----------------------------------------------------------------- | :-------------------------------------------------------------------- | :----------------------------------------- |
| Spoofing               | Triggering fake user events to spam customers with tasks/reminders | Emit workflow triggers only from verified domain service events       | `ac_8_1` domain-event trigger tests        |
| Tampering              | AI or external input altering workflow financial/point actions     | Workflows run via deterministic engine; AI has zero mutation access   | `ac_8_3` AI non-mutation boundary tests    |
| Repudiation            | Business or customer disputes task dispatch or reminder timing     | Log `taskId`, `triggerEvent`, UTC timestamps (`Scheduled/Dispatched`) | `ac_8_1` & `ac_8_2` state transition tests |
| Information disclosure | Sending another business's survey or task to a customer            | Bind `businessId` + `customerId` on every `WorkflowTask`              | Tenant-scoped task dispatch tests          |
| Denial of service      | Misconfigured zero-delay loop flooding Redis reminder queues       | Enforce minimum reminder intervals, max retries, and idempotent jobs  | `ac_8_2` reminder deduplication tests      |
| Elevation of privilege | Staff without workflow permissions creating/activating workflows   | Enforce RBAC workflow management permissions at API boundary          | Workflow RBAC authorization tests          |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
