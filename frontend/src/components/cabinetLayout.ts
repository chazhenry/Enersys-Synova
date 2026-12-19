// Scene units derived from the cabinet photo, not manufacturing dimensions.
// Y increases upwards. Changing the population never moves the physical slots.
export const displayTop = 1.425;
export const displayBottom = .045;
export const displayY = (displayTop + displayBottom) / 2;
export const bezelHeight = 1.57;
export const displayScale = (displayTop - displayBottom) / bezelHeight;
export const bayTop = -.15;
export const bayPitch = .37;
export const bayHeight = .34;
export const bayY = (index:number) => bayTop - bayHeight / 2 - index * bayPitch;
// Leave room for the rolled edge of the grille around the display.
export const coverBevel = .016;
export const coverLip = displayBottom - coverBevel - .012;
export const coverNotch = .83 * .93 / 2 + coverBevel + .012;
