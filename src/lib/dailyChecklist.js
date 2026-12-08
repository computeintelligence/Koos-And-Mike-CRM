// The fixed social-media checklist the team ticks off every day.
// These groups are seeded into daily_tasks for each day they are viewed.
export const DAILY_CHECKLIST = [
  {
    group: "Daily Posts",
    items: [
      "Motivation of the Day",
      "Congratulations",
      "Detailing Post",
      "Motoring News",
      "Sunday Delivery Video",
    ],
  },
  {
    group: "Posts K&M",
    items: [
      "Post 3x Compare",
      "Car of the day and Motivation of the day",
      "SOLD video",
      "Chasis Car",
      "Happy customer",
      "Motivation of the day",
      "Review of the day",
      "Insurance post",
      "Whatsapp group link",
      "Instalment post",
      "Radio channel link",
    ],
  },
];

export const DAILY_CHECKLIST_TOTAL = DAILY_CHECKLIST.reduce((count, group) => count + group.items.length, 0);
