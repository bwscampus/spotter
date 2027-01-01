// How the booth's pages say a person's name, for someone who gave one and for
// someone who didn't ("Your booth partner", "Your partner").

/** A name inside a sentence: "Dana Reyes", or "your booth partner" for someone who gave none. */
export const inSentence = (name: string) => name.replace(/^Your /, "your ");
const unnamed = (name: string) => /^your /i.test(name);
/** Whose board: "Dana’s", or "theirs". */
export const whose = (name: string) => (unnamed(name) ? "theirs" : `${name.split(" ")[0]}’s`);
/** The button that changes nothing: "Keep Sam", or "Keep them". */
export const keepLabel = (name: string) => `Keep ${unnamed(name) ? "them" : name.split(" ")[0]}`;
