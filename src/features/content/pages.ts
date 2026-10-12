/**
 * Informational page content. DRAFT copy: the business owner must review
 * every policy (and legal counsel should review legal pages) before launch.
 * Avoid promising timelines or terms that aren't confirmed.
 */
export type InfoPage = {
  title: string;
  intro: string;
  sections: { heading: string; body: string }[];
};

export const PAGES: Record<string, InfoPage> = {
  about: {
    title: "About LEZIVA",
    intro:
      "LEZIVA is a womenswear label for sarees, kurtis, dresses and festive wear — rooted in Indian textile traditions and designed for how women dress today.",
    sections: [
      {
        heading: "What we make",
        body: "Sarees, kurta sets, dresses, co-ords and festive pieces, with attention to fabric, finish and fit.",
      },
      {
        heading: "How we work",
        body: "We choose natural and traditional fabrics wherever we can, and describe every material honestly on its product page.",
      },
    ],
  },
  contact: {
    title: "Contact",
    intro: "We're happy to help with sizing, orders and anything else.",
    sections: [
      {
        heading: "Customer care",
        body: "Our customer care email and phone line will be published here before the store opens for orders.",
      },
    ],
  },
  faqs: {
    title: "Frequently asked questions",
    intro: "Answers to common questions. More will be added as checkout and delivery go live.",
    sections: [
      {
        heading: "Do I need an account to shop?",
        body: "You can browse and add pieces to your bag without an account. An account lets you save a wishlist and addresses.",
      },
      {
        heading: "Are prices inclusive of tax?",
        body: "Yes. Prices shown are in Indian Rupees and include applicable taxes. Shipping, where charged, is shown at checkout.",
      },
      {
        heading: "How do I find my size?",
        body: "Every apparel page links to our size guide. Sarees are free size.",
      },
    ],
  },
  "size-guide": {
    title: "Size guide",
    intro:
      "Body measurements in inches. If you're between sizes, choose the larger size for a relaxed fit.",
    sections: [
      { heading: "XS", body: "Bust 32 · Waist 26 · Hip 35" },
      { heading: "S", body: "Bust 34 · Waist 28 · Hip 37" },
      { heading: "M", body: "Bust 36 · Waist 30 · Hip 39" },
      { heading: "L", body: "Bust 38 · Waist 32 · Hip 41" },
      { heading: "XL", body: "Bust 40 · Waist 34 · Hip 43" },
      {
        heading: "Sarees",
        body: "Free size. Saree length and blouse-piece length are listed on each product page.",
      },
    ],
  },
  "shipping-policy": {
    title: "Shipping policy",
    intro: "We ship within India.",
    sections: [
      {
        heading: "Delivery times and charges",
        body: "Delivery options, timelines and any charges for your PIN code are shown at checkout before you pay.",
      },
    ],
  },
  "returns-policy": {
    title: "Returns policy",
    intro: "Our full returns and exchange terms will be published here before orders open.",
    sections: [
      {
        heading: "Condition of returned items",
        body: "Items should be unworn, unwashed and returned with original tags and packaging.",
      },
    ],
  },
  "privacy-policy": {
    title: "Privacy policy",
    intro: "This page explains what personal data LEZIVA collects and why.",
    sections: [
      {
        heading: "What we collect",
        body: "Your email and name when you create an account, delivery addresses you save, items in your wishlist, and your email if you subscribe to our newsletter.",
      },
      {
        heading: "How we use it",
        body: "To run your account, deliver orders and, only if you agree, send newsletters. We do not sell your personal data.",
      },
      {
        heading: "Your choices",
        body: "You can update your details, unsubscribe from emails and request deletion of your data from your account page.",
      },
    ],
  },
  terms: {
    title: "Terms of service",
    intro:
      "These terms will govern your use of the LEZIVA store. The complete terms will be published here before orders open.",
    sections: [
      {
        heading: "Prices",
        body: "Prices are in Indian Rupees and include applicable taxes. We may correct errors in pricing or product information.",
      },
    ],
  },
  "cookie-policy": {
    title: "Cookie policy",
    intro: "We use only what is needed to run the store.",
    sections: [
      {
        heading: "Essential storage",
        body: "We store your sign-in session and the contents of your shopping bag in your browser so the site works as expected.",
      },
      {
        heading: "Analytics and marketing",
        body: "We do not currently use advertising cookies. If that changes, we will update this page and ask for consent where required.",
      },
    ],
  },
  accessibility: {
    title: "Accessibility",
    intro: "We want LEZIVA to be usable by everyone.",
    sections: [
      {
        heading: "Our approach",
        body: "We aim to meet WCAG 2.1 AA: keyboard navigation, visible focus, descriptive image text, readable contrast and support for reduced motion.",
      },
      {
        heading: "Feedback",
        body: "If something is difficult to use, please tell us via our contact page so we can fix it.",
      },
    ],
  },
};
