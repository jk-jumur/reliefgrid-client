import type { UserRole } from "@/lib/auth-context";

export type FieldKind =
  | "text"
  | "textarea"
  | "number"
  | "select"
  | "reference"
  | "comma-list"
  | "checkbox"
  | "image";

export interface ReferenceFieldConfig {
  endpoint: string;
  labelKeys: string[];
  multiple?: boolean;
  statuses?: string[];
  availability?: string;
  hasRemainingQuantity?: boolean;
  hasAvailableStock?: boolean;
  dependsOn?: {
    fieldName: string;
    recordKey: string;
  };
}

export interface FormFieldConfig {
  name: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  min?: number;
  max?: number;
  placeholder?: string;
  options?: string[];
  reference?: ReferenceFieldConfig;
  help?: string;
  wide?: boolean;
}

export interface ColumnConfig {
  key: string;
  label: string;
  kind?: "status" | "priority" | "date" | "number" | "list";
}

export interface FilterConfig {
  key: string;
  label: string;
  options: string[];
}

export interface ModuleConfig {
  title: string;
  eyebrow: string;
  description: string;
  endpoint: string;
  singular: string;
  createRoles?: UserRole[];
  editRoles?: UserRole[];
  searchKey?: string;
  filters?: FilterConfig[];
  columns: ColumnConfig[];
  fields?: FormFieldConfig[];
  editFields?: FormFieldConfig[];
}

const coordinators: UserRole[] = ["system_admin", "emergency_coordinator"];
const incidentReporters: UserRole[] = [
  "citizen",
  "relief_organization",
  "emergency_coordinator",
  "system_admin",
];
const orgAdmins: UserRole[] = ["system_admin", "relief_organization"];
const shelterManagers: UserRole[] = [
  "system_admin",
  "emergency_coordinator",
  "shelter_manager",
];
const taskManagers: UserRole[] = ["system_admin", "emergency_coordinator"];

export const moduleConfigs: Record<string, ModuleConfig> = {
  incidents: {
    title: "Incident management",
    eyebrow: "Emergency operations",
    description:
      "Review priority-ranked incident reports, verify details, and coordinate response.",
    endpoint: "/incidents",
    singular: "incident",
    editRoles: coordinators,
    searchKey: "search",
    createRoles: incidentReporters,
    filters: [
      { key: "status", label: "Status", options: ["reported", "under_review", "verified", "in_progress", "resolved", "closed"] },
      { key: "priority", label: "Priority", options: ["critical", "high", "medium", "low"] },
      { key: "category", label: "Category", options: ["flood", "cyclone", "earthquake", "fire", "landslide", "infrastructure_failure"] },
    ],
    columns: [
      { key: "title", label: "Incident" },
      { key: "category", label: "Category" },
      { key: "priority", label: "Priority", kind: "priority" },
      { key: "status", label: "Status", kind: "status" },
      { key: "affectedPopulation", label: "People affected", kind: "number" },
      { key: "location", label: "Location" },
      { key: "createdAt", label: "Reported", kind: "date" },
    ],
    fields: [
      { name: "title", label: "Incident title", kind: "text", required: true, min: 5, max: 150, placeholder: "Enter the incident title" },
      { name: "category", label: "Category", kind: "select", required: true, options: ["flood", "cyclone", "earthquake", "fire", "landslide", "infrastructure_failure"] },
      { name: "severity", label: "Severity", kind: "select", required: true, options: ["low", "medium", "high", "critical"] },
      { name: "locationRisk", label: "Location risk", kind: "select", required: true, options: ["low", "medium", "high", "critical"] },
      { name: "location", label: "Location", kind: "text", required: true, min: 3, max: 300, placeholder: "Enter the incident location" },
      { name: "affectedPopulation", label: "People affected", kind: "number", required: true, min: 0 },
      { name: "latitude", label: "Latitude", kind: "number", required: true, min: -90, max: 90 },
      { name: "longitude", label: "Longitude", kind: "number", required: true, min: -180, max: 180 },
      { name: "description", label: "What happened?", kind: "textarea", required: true, min: 10, max: 2000, wide: true, placeholder: "Describe the situation, immediate risks, and assistance needed." },
      { name: "imageFile", label: "Incident photo (optional)", kind: "image", wide: true },
      { name: "assignedCoordinator", label: "Response coordinator", kind: "reference", reference: { endpoint: "/admin/users?role=emergency_coordinator&isActive=true&limit=100", labelKeys: ["name", "email"] }, help: "System administrators can assign an active coordinator." },
    ],
    editFields: [
      { name: "title", label: "Incident title", kind: "text", min: 5, max: 150 },
      { name: "category", label: "Category", kind: "select", options: ["flood", "cyclone", "earthquake", "fire", "landslide", "infrastructure_failure"] },
      { name: "severity", label: "Severity", kind: "select", options: ["low", "medium", "high", "critical"] },
      { name: "locationRisk", label: "Location risk", kind: "select", options: ["low", "medium", "high", "critical"] },
      { name: "priority", label: "Priority override", kind: "select", options: ["low", "medium", "high", "critical"], help: "Setting a priority records an override in incident history." },
      { name: "location", label: "Location", kind: "text", min: 3, max: 300 },
      { name: "latitude", label: "Latitude", kind: "number", min: -90, max: 90 },
      { name: "longitude", label: "Longitude", kind: "number", min: -180, max: 180 },
      { name: "affectedPopulation", label: "People affected", kind: "number", min: 0 },
      { name: "description", label: "What happened?", kind: "textarea", min: 10, max: 2000, wide: true },
      { name: "imageFile", label: "Replace incident photo (optional)", kind: "image", wide: true },
      { name: "assignedCoordinator", label: "Response coordinator", kind: "reference", reference: { endpoint: "/admin/users?role=emergency_coordinator&isActive=true&limit=100", labelKeys: ["name", "email"] } },
    ],
  },
  requests: {
    title: "Emergency requests",
    eyebrow: "Community needs",
    description:
      "Submit and track requests for assistance. Coordinators review and prioritize open needs.",
    endpoint: "/emergency-requests",
    singular: "request",
    editRoles: coordinators,
    searchKey: "search",
    createRoles: incidentReporters,
    filters: [
      { key: "status", label: "Status", options: ["pending", "under_review", "verified", "assigned", "in_progress", "completed", "rejected"] },
      { key: "priority", label: "Priority", options: ["critical", "high", "medium", "low"] },
      { key: "requestType", label: "Request type", options: ["food", "drinking_water", "medical_supply", "shelter", "rescue", "transportation"] },
    ],
    columns: [
      { key: "requestType", label: "Need" },
      { key: "requiredQuantity", label: "Quantity", kind: "number" },
      { key: "priority", label: "Priority", kind: "priority" },
      { key: "status", label: "Status", kind: "status" },
      { key: "affectedPeople", label: "People", kind: "number" },
      { key: "location", label: "Location" },
      { key: "submittedAt", label: "Submitted", kind: "date" },
    ],
    fields: [
      { name: "requestType", label: "Request type", kind: "select", required: true, options: ["food", "drinking_water", "medical_supply", "shelter", "rescue", "transportation"] },
      { name: "urgency", label: "Urgency", kind: "select", required: true, options: ["low", "medium", "high", "critical"] },
      { name: "requiredQuantity", label: "Quantity needed", kind: "number", required: true, min: 1 },
      { name: "affectedPeople", label: "People affected", kind: "number", required: true, min: 1 },
      { name: "locationRisk", label: "Location risk", kind: "select", required: true, options: ["low", "medium", "high", "critical"] },
      { name: "location", label: "Location", kind: "text", required: true, min: 3, max: 300 },
      { name: "latitude", label: "Latitude", kind: "number", required: true, min: -90, max: 90 },
      { name: "longitude", label: "Longitude", kind: "number", required: true, min: -180, max: 180 },
      { name: "incidentId", label: "Related incident (optional)", kind: "reference", reference: { endpoint: "/incidents?limit=100", labelKeys: ["title", "location", "status"] }, wide: true },
      { name: "description", label: "Describe the need", kind: "textarea", required: true, min: 10, max: 2000, wide: true },
    ],
    editFields: [
      { name: "urgency", label: "Urgency", kind: "select", options: ["low", "medium", "high", "critical"] },
      { name: "priority", label: "Priority override", kind: "select", options: ["low", "medium", "high", "critical"], help: "Setting a priority records an override in request history." },
      { name: "requiredQuantity", label: "Quantity needed", kind: "number", min: 1 },
      { name: "affectedPeople", label: "People affected", kind: "number", min: 1 },
      { name: "description", label: "Describe the need", kind: "textarea", min: 10, max: 2000, wide: true },
    ],
  },
  resources: {
    title: "Resource inventory",
    eyebrow: "Relief supply",
    description:
      "Manage organization inventory, available stock, and recorded resource movements.",
    endpoint: "/resources",
    singular: "resource",
    editRoles: orgAdmins,
    searchKey: "search",
    createRoles: orgAdmins,
    filters: [
      { key: "availability", label: "Availability", options: ["available", "low_stock", "out_of_stock"] },
      { key: "category", label: "Category", options: ["food_packages", "drinking_water", "medical_supplies", "emergency_kits", "blankets", "rescue_equipment", "transportation_resources"] },
    ],
    columns: [
      { key: "name", label: "Resource" },
      { key: "category", label: "Category" },
      { key: "availableQuantity", label: "Available", kind: "number" },
      { key: "allocatedQuantity", label: "Allocated", kind: "number" },
      { key: "availability", label: "Stock status", kind: "status" },
      { key: "storageLocation", label: "Storage location" },
    ],
    fields: [
      { name: "name", label: "Resource name", kind: "text", required: true, min: 2, max: 150 },
      { name: "category", label: "Category", kind: "select", required: true, options: ["food_packages", "drinking_water", "medical_supplies", "emergency_kits", "blankets", "rescue_equipment", "transportation_resources"] },
      { name: "availableQuantity", label: "Initial quantity", kind: "number", required: true, min: 0 },
      { name: "storageLocation", label: "Storage location", kind: "text", required: true, min: 3, max: 300 },
      { name: "organizationId", label: "Organization", kind: "reference", required: true, reference: { endpoint: "/organizations?status=active&limit=100", labelKeys: ["name", "region"] } },
    ],
    editFields: [
      { name: "name", label: "Resource name", kind: "text", min: 2, max: 150 },
      { name: "storageLocation", label: "Storage location", kind: "text", min: 3, max: 300 },
    ],
  },
  allocations: {
    title: "Resource allocations",
    eyebrow: "Distribution tracking",
    description:
      "Reserve inventory for verified requests and follow each distribution through delivery.",
    endpoint: "/resource-allocations",
    singular: "allocation",
    searchKey: "search",
    filters: [
      { key: "status", label: "Status", options: ["pending", "approved", "preparing", "dispatched", "in_transit", "delivered", "completed", "cancelled"] },
    ],
    columns: [
      { key: "emergencyRequestId", label: "Request" },
      { key: "resourceId", label: "Resource" },
      { key: "allocationQuantity", label: "Quantity", kind: "number" },
      { key: "organizationId", label: "Organization" },
      { key: "status", label: "Distribution status", kind: "status" },
      { key: "createdAt", label: "Created", kind: "date" },
    ],
    createRoles: ["system_admin", "emergency_coordinator", "relief_organization"],
    fields: [
      { name: "emergencyRequestId", label: "Verified or assigned request", kind: "reference", required: true, reference: { endpoint: "/emergency-requests?limit=100", labelKeys: ["requestType", "location", "status"], statuses: ["verified", "assigned"], hasRemainingQuantity: true } },
      { name: "resourceId", label: "Available resource", kind: "reference", required: true, reference: { endpoint: "/resources?limit=100", labelKeys: ["name", "category", "availableQuantity"], hasAvailableStock: true, dependsOn: { fieldName: "organizationId", recordKey: "organizationId" } } },
      { name: "organizationId", label: "Responsible organization", kind: "reference", required: true, reference: { endpoint: "/organizations?status=active&limit=100", labelKeys: ["name", "region"] } },
      { name: "allocationQuantity", label: "Quantity to allocate", kind: "number", required: true, min: 1 },
    ],
  },
  shelters: {
    title: "Shelter management",
    eyebrow: "Safe accommodation",
    description:
      "Monitor shelter capacity, facilities, occupancy, and availability across the response area.",
    endpoint: "/shelters",
    singular: "shelter",
    editRoles: shelterManagers,
    searchKey: "search",
    createRoles: shelterManagers,
    filters: [
      { key: "status", label: "Status", options: ["active", "full", "inactive", "under_maintenance"] },
    ],
    columns: [
      { key: "name", label: "Shelter" },
      { key: "location", label: "Location" },
      { key: "currentOccupancy", label: "Occupancy", kind: "number" },
      { key: "totalCapacity", label: "Capacity", kind: "number" },
      { key: "availableCapacity", label: "Available", kind: "number" },
      { key: "status", label: "Status", kind: "status" },
    ],
    fields: [
      { name: "name", label: "Shelter name", kind: "text", required: true, min: 3, max: 150 },
      { name: "location", label: "Location", kind: "text", required: true, min: 3, max: 300 },
      { name: "latitude", label: "Latitude", kind: "number", required: true, min: -90, max: 90 },
      { name: "longitude", label: "Longitude", kind: "number", required: true, min: -180, max: 180 },
      { name: "totalCapacity", label: "Total capacity", kind: "number", required: true, min: 1 },
      { name: "shelterManagerId", label: "Shelter manager (optional)", kind: "reference", reference: { endpoint: "/admin/users?role=shelter_manager&isActive=true&limit=100", labelKeys: ["name", "email"] }, help: "System administrators can assign an active shelter manager." },
      { name: "facilities", label: "Facilities", kind: "comma-list", placeholder: "Clean water, first aid, accessible washrooms", wide: true },
    ],
    editFields: [
      { name: "name", label: "Shelter name", kind: "text", min: 3, max: 150 },
      { name: "location", label: "Location", kind: "text", min: 3, max: 300 },
      { name: "latitude", label: "Latitude", kind: "number", min: -90, max: 90 },
      { name: "longitude", label: "Longitude", kind: "number", min: -180, max: 180 },
      { name: "totalCapacity", label: "Total capacity", kind: "number", min: 1 },
      { name: "shelterManagerId", label: "Shelter manager", kind: "reference", reference: { endpoint: "/admin/users?role=shelter_manager&isActive=true&limit=100", labelKeys: ["name", "email"] } },
      { name: "status", label: "Shelter status", kind: "select", options: ["active", "full", "inactive", "under_maintenance"] },
      { name: "facilities", label: "Facilities", kind: "comma-list", placeholder: "Clean water, first aid, accessible washrooms", wide: true },
    ],
  },
  volunteers: {
    title: "Volunteer directory",
    eyebrow: "People & skills",
    description:
      "Review volunteer skills and availability for coordinated field response.",
    endpoint: "/volunteers",
    singular: "volunteer",
    editRoles: ["volunteer", ...coordinators],
    searchKey: "search",
    filters: [
      { key: "availability", label: "Availability", options: ["available", "assigned", "unavailable"] },
    ],
    columns: [
      { key: "fullName", label: "Volunteer" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone" },
      { key: "skills", label: "Skills", kind: "list" },
      { key: "availability", label: "Availability", kind: "status" },
    ],
    createRoles: ["volunteer", ...coordinators],
    fields: [
      { name: "fullName", label: "Full name", kind: "text", required: true, min: 3, max: 100 },
      { name: "email", label: "Email", kind: "text", required: true },
      { name: "phone", label: "Phone", kind: "text", required: true },
      { name: "skills", label: "Skills", kind: "comma-list", required: true, wide: true },
      { name: "userId", label: "Volunteer account", kind: "reference", required: true, reference: { endpoint: "/volunteers/eligible-accounts", labelKeys: ["name", "email"] }, wide: true },
    ],
    editFields: [
      { name: "phone", label: "Phone", kind: "text" },
      { name: "skills", label: "Skills", kind: "comma-list", wide: true },
    ],
  },
  teams: {
    title: "Response teams",
    eyebrow: "Field coordination",
    description:
      "Group available volunteers and coordinate team deployment to active incidents.",
    endpoint: "/teams",
    singular: "team",
    searchKey: "search",
    createRoles: taskManagers,
    filters: [
      { key: "status", label: "Status", options: ["active", "deployed", "inactive"] },
    ],
    columns: [
      { key: "name", label: "Team" },
      { key: "description", label: "Mission" },
      { key: "volunteerIds", label: "Members", kind: "list" },
      { key: "status", label: "Status", kind: "status" },
    ],
    fields: [
      { name: "name", label: "Team name", kind: "text", required: true, min: 3, max: 100 },
      { name: "description", label: "Team mission", kind: "textarea", required: true, min: 10, max: 1000, wide: true },
      { name: "volunteerIds", label: "Available volunteers", kind: "reference", required: true, reference: { endpoint: "/volunteers?availability=available&limit=100", labelKeys: ["fullName", "skills"], multiple: true }, help: "Select one or more available volunteer profiles.", wide: true },
    ],
  },
  tasks: {
    title: "Response tasks",
    eyebrow: "Assignments & field work",
    description:
      "Assign field work, follow task progress, and preserve reports from deployed volunteers.",
    endpoint: "/tasks",
    singular: "task",
    searchKey: "search",
    filters: [
      { key: "status", label: "Status", options: ["assigned", "in_progress", "completed", "cancelled"] },
    ],
    columns: [
      { key: "title", label: "Task" },
      { key: "location", label: "Location" },
      { key: "status", label: "Status", kind: "status" },
      { key: "volunteerIds", label: "Assigned volunteers", kind: "list" },
      { key: "createdAt", label: "Assigned", kind: "date" },
    ],
    createRoles: taskManagers,
    fields: [
      { name: "title", label: "Task title", kind: "text", required: true, min: 3, max: 150 },
      { name: "description", label: "Task instructions", kind: "textarea", required: true, min: 10, max: 2000, wide: true },
      { name: "location", label: "Location", kind: "text", required: true, min: 3, max: 300 },
      { name: "latitude", label: "Latitude", kind: "number", required: true, min: -90, max: 90 },
      { name: "longitude", label: "Longitude", kind: "number", required: true, min: -180, max: 180 },
      { name: "volunteerIds", label: "Available volunteers (optional)", kind: "reference", reference: { endpoint: "/volunteers?availability=available&limit=100", labelKeys: ["fullName", "skills"], multiple: true }, wide: true },
      { name: "teamId", label: "Active team (optional)", kind: "reference", reference: { endpoint: "/teams?status=active&limit=100", labelKeys: ["name", "description"] } },
      { name: "incidentId", label: "Incident (optional)", kind: "reference", reference: { endpoint: "/incidents?limit=100", labelKeys: ["title", "location", "status"] } },
      { name: "emergencyRequestId", label: "Emergency request (optional)", kind: "reference", reference: { endpoint: "/emergency-requests?limit=100", labelKeys: ["requestType", "location", "status"], statuses: ["verified", "assigned", "in_progress"] } },
    ],
  },
  organizations: {
    title: "Organizations",
    eyebrow: "Network partners",
    description:
      "Manage relief partners and maintain an accurate, trusted response network.",
    endpoint: "/organizations",
    singular: "organization",
    editRoles: ["system_admin"],
    searchKey: "search",
    createRoles: ["system_admin"],
    filters: [
      { key: "status", label: "Status", options: ["active", "suspended"] },
    ],
    columns: [
      { key: "name", label: "Organization" },
      { key: "region", label: "Region" },
      { key: "description", label: "Description" },
      { key: "status", label: "Status", kind: "status" },
    ],
    fields: [
      { name: "name", label: "Organization name", kind: "text", required: true, min: 2, max: 150 },
      { name: "region", label: "Region", kind: "text", required: true, min: 2, max: 150 },
      { name: "description", label: "About the organization", kind: "textarea", required: true, min: 10, max: 1000, wide: true },
    ],
    editFields: [
      { name: "name", label: "Organization name", kind: "text", min: 2, max: 160 },
      { name: "region", label: "Region", kind: "text", min: 2, max: 160 },
      { name: "description", label: "About the organization", kind: "textarea", max: 1000, wide: true },
    ],
  },
  users: {
    title: "User access",
    eyebrow: "Identity & permissions",
    description:
      "Review accounts and control roles, organization assignments, and active access.",
    endpoint: "/admin/users",
    singular: "user",
    searchKey: "search",
    filters: [
      { key: "role", label: "Role", options: ["system_admin", "emergency_coordinator", "relief_organization", "volunteer", "shelter_manager", "citizen"] },
      { key: "isActive", label: "Account status", options: ["true", "false"] },
    ],
    columns: [
      { key: "name", label: "Name" },
      { key: "email", label: "Email" },
      { key: "role", label: "Role" },
      { key: "organizationId", label: "Organization" },
      { key: "isActive", label: "Active", kind: "status" },
    ],
  },
};

export const detailEndpoints: Record<string, string> = Object.fromEntries(
  Object.entries(moduleConfigs).map(([section, config]) => [
    section,
    config.endpoint,
  ]),
);

export const specialSections = new Set([
  "map",
  "reports",
  "notifications",
  "activity",
  "settings",
  "profile",
]);
