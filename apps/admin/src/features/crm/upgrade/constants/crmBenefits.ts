export const CRM_FEATURE_KEYS = [
  "customers",
  "contacts",
  "support",
  "pipeline",
  "tasks",
  "reports",
  "partners",
] as const;

export type CrmFeature = (typeof CRM_FEATURE_KEYS)[number];

export type CrmBenefit = {
  path: string;
  title: string;
  openingPhrase: string;
  description: string;
};

export const CRM_BENEFITS: Record<CrmFeature, CrmBenefit> = {
  customers: {
    path: "/crm/customers",
    title: "Customers",
    openingPhrase: "your customers",
    description:
      "See every shopper who has bought from your brand, what they ordered and how much they spent.",
  },
  contacts: {
    path: "/crm/contacts",
    title: "Contacts",
    openingPhrase: "your contacts",
    description:
      "Keep a list of people who haven't bought yet, like leads and possible partners, with where each one stands and who on your team looks after them.",
  },
  support: {
    path: "/crm/support",
    title: "Customer tickets",
    openingPhrase: "your customer tickets",
    description:
      "Keep your customers' problems and requests in one list. Give each one to someone on your team and update it until it is solved.",
  },
  pipeline: {
    path: "/crm/pipeline",
    title: "Sales board",
    openingPhrase: "your sales board",
    description:
      "Follow each sales opportunity from first contact to won or lost, and move it along the board as the conversation moves forward.",
  },
  tasks: {
    path: "/crm/tasks",
    title: "Tasks",
    openingPhrase: "your tasks",
    description:
      "Write down follow-ups, give each one an owner and a due date, and tick it off when it is done.",
  },
  reports: {
    path: "/crm/reports",
    title: "Reports",
    openingPhrase: "your reports",
    description:
      "See what you have won, what is still in progress, and how quickly your team solves tickets.",
  },
  partners: {
    path: "/crm/partners",
    title: "Partners",
    openingPhrase: "your partners",
    description:
      "See the muses who tag your products, share links or bring in sales, and how each product is doing with them.",
  },
};
