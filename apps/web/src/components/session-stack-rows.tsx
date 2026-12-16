import { STACK_ROLES, type SessionStackDTO } from "@pivot/core/types";

/**
 * The skills chosen for this design session at its options checkpoint, as rows of the session's details list. A
 * session with none recorded (older sessions, small fixes) shows nothing.
 */
export function SessionStackRows({ stack }: { stack: SessionStackDTO | null | undefined }) {
  if (!stack) return null;
  // jsonb doesn't keep key order: show the roles in their fixed order
  const roles = STACK_ROLES.flatMap((role) => (stack.roles[role] ? [[role, stack.roles[role]] as const] : []));
  return (
    <>
      <dt className="text-ink-muted">Skills</dt>
      <dd className="text-ink-secondary">
        <ul>
          {roles.map(([role, skill]) => (
            <li key={role} className="[overflow-wrap:anywhere]">
              <span className="text-ink-muted">{role}</span> <span className="text-ink">{skill}</span>
            </li>
          ))}
          {stack.extra?.map((x) => (
            <li key={x.skill} className="[overflow-wrap:anywhere]">
              <span className="text-ink">{x.skill}</span> <span className="text-ink-subtle">· {x.job}</span>
            </li>
          ))}
        </ul>
        {stack.reason && <p className="mt-0.5 [overflow-wrap:anywhere] text-ink-subtle">{stack.reason}</p>}
        <p className="mt-0.5 [overflow-wrap:anywhere] text-ink-subtle">
          Your answer: <q>{stack.userWords}</q>
        </p>
      </dd>
    </>
  );
}
