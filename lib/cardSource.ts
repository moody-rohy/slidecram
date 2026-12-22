/** Cards written by hand have no slide. Stored as slide 0, since real slides start at 1. */
export const ADDED_BY_HAND = 0;

export const isAddedByHand = (card: { sourcePage: number }) => card.sourcePage === ADDED_BY_HAND;

export const sourceLabel = (sourcePage: number) => (sourcePage === ADDED_BY_HAND ? "Added by you" : `Slide ${sourcePage}`);
