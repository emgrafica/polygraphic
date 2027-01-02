import { knowledgeStories } from "./knowledge-stories.js";
import { worldStories } from "./world-stories.js";
import { TYPES, CATEGORIES } from "./theme.js";
export { TYPES, CATEGORIES };

const rows = [
  [
    "The story behind the studio",
    "Brand stories",
    "Design",
    "A little context. A clear point of view. A brand people can believe in.",
    6,
    "The reason we exist",
    "Good design starts with a better question.",
    "Make the complicated feel simple.",
    "We turn ideas into experiences that people understand, remember, and use.",
  ],
  [
    "Make the next big thing make sense",
    "Pitch decks",
    "Strategy",
    "Turn a bold idea into a story people want to be part of.",
    7,
    "A possibility worth pursuing",
    "The best ideas deserve a clear beginning.",
    "Build belief before you ask for commitment.",
    "Name the problem, show a different future, and make the next step tangible.",
  ],
  [
    "From complexity to clarity",
    "Case studies",
    "Technology",
    "The challenge, the process, and the difference a considered approach can make.",
    6,
    "A clearer digital experience",
    "Too many tools. Too little understanding.",
    "Clarity is a design decision.",
    "Map the real problem, test a small intervention, then measure what changes.",
  ],
  [
    "Teach something that stays",
    "Learning",
    "Culture",
    "A practical structure for sharing knowledge that lasts beyond the last slide.",
    5,
    "Make learning memorable",
    "Information is only the beginning.",
    "Give people something to do with it.",
    "Introduce one idea, make it concrete, and invite the audience to try it.",
  ],
  [
    "A different way to see it",
    "Ideas & perspectives",
    "Culture",
    "Open a conversation. Challenge a familiar assumption. Offer a fresh perspective.",
    5,
    "Change the frame",
    "What if our first assumption is wrong?",
    "New questions create new possibilities.",
    "Step outside the familiar, explore an alternative, and see what becomes possible.",
  ],
  [
    "Meet your next favourite product",
    "Product stories",
    "Design",
    "Put people at the centre of your next product introduction.",
    6,
    "Designed around real life",
    "Start with the person, not the feature.",
    "Show the difference it makes.",
    "Connect a real need to a thoughtful solution and one clear way to get started.",
  ],
  [
    "Small studio. Big point of view.",
    "Brand stories",
    "Culture",
    "An independent voice, a considered practice, a story that is yours.",
    5,
    "Independent by design",
    "A small team can ask bigger questions.",
    "Attention is our greatest resource.",
    "We work closely, think openly, and make each detail earn its place.",
  ],
  [
    "A future worth building",
    "Pitch decks",
    "Sustainability",
    "Make the case for a better future with a story rooted in real change.",
    6,
    "Build for the long view",
    "Progress needs a purpose.",
    "A better future starts with a specific action.",
    "Define an opportunity, explain your approach, and invite people to build with you.",
  ],
  [
    "The workplace, reimagined",
    "Case studies",
    "Technology",
    "A modern take on the original Digital Stories workplace narratives.",
    6,
    "Work that works for people",
    "Tools should support the experience.",
    "Start with how people actually work.",
    "Listen to daily frustrations, connect the right services, and evaluate the human outcome.",
  ],
  [
    "The art of a good question",
    "Learning",
    "Strategy",
    "Use curiosity to turn a presentation into a shared discovery.",
    5,
    "Lead with curiosity",
    "A good question makes room for thought.",
    "Understanding grows through conversation.",
    "Ask something specific, listen without rushing, and build on what you learn.",
  ],
  [
    "Less, but with purpose",
    "Ideas & perspectives",
    "Design",
    "A short exploration of clarity, restraint, and meaningful design.",
    5,
    "Give the idea room",
    "Everything on the page asks for attention.",
    "Choose what deserves it.",
    "Remove the distractions until the central idea becomes impossible to miss.",
  ],
  [
    "An idea, made tangible",
    "Product stories",
    "Technology",
    "Connect the promise of your product to a moment in someone’s day.",
    6,
    "From possibility to practice",
    "A feature is not yet a benefit.",
    "Make the outcome visible.",
    "Show a familiar situation, demonstrate the change, and let the experience tell the story.",
  ],
];
const studioStories = rows.map(
  (
    [
      title,
      type,
      category,
      description,
      count,
      opening,
      problem,
      insight,
      outcome,
    ],
    index,
  ) => ({
    id: title
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, "")
      .trim()
      .replace(/ +/g, "-"),
    title,
    type,
    category,
    description,
    duration: `${count + 1} min`,
    featured: index < 3,
    access: index === 0 ? "demo" : "template",
    slides: [
      {
        title: opening,
        body: description,
        notes:
          "Introduce yourself and explain why this story matters to this audience.",
      },
      {
        title: problem,
        body: "Begin with a situation your audience recognises. Give them a reason to care.",
        notes:
          "Replace this prompt with a concrete example from your own experience.",
      },
      {
        title: insight,
        body: "One idea. A clear point of view. Something to carry into the conversation.",
        notes:
          "Pause here. Invite the audience to consider what changes for them.",
      },
      {
        title: "The story takes shape.",
        body: outcome,
        notes:
          "Bring the idea to life with your own example. Avoid unsupported claims.",
      },
      ...(count > 5
        ? [
            {
              title: "Make the next step clear.",
              body: "Tell your audience what happens next, who it is for, and how to get involved.",
              notes: "Add a specific and achievable next step.",
            },
          ]
        : []),
      ...(count > 6
        ? [
            {
              title: "An invitation to build together.",
              body: "Explain the support you need and the value you can create together.",
              notes: "Be direct about the commitment you are asking for.",
            },
          ]
        : []),
      {
        title: "Let’s start a conversation.",
        body: "studio@emgrafica.com",
        notes: "Thank your audience. Make space for questions.",
      },
    ],
  }),
);

export const stories = [...worldStories, ...studioStories, ...knowledgeStories];
