/** What the templates are for, in the order both pages that list them have: `templates/catalog.json` names the areas by these ids. */
export const AREAS = [
  { id: 'hr', label: 'People' },
  { id: 'sales', label: 'Sales' },
  { id: 'customer-service', label: 'Customer service' },
  { id: 'events', label: 'Events' },
  { id: 'operations', label: 'Operations' },
  { id: 'healthcare-administration', label: 'Healthcare administration' },
] as const
