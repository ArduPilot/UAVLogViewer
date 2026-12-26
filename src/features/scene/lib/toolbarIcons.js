// Icons of the 3D view's toolbar that Font Awesome does not have, as SVG.

const icon = (shapes, strokeWidth) =>
    `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round">${shapes}</svg>`;

// a quadcopter from above
const DRONE =
    '<circle cx="8.1" cy="8.1" r="2"/><circle cx="15.9" cy="8.1" r="2"/>' +
    '<circle cx="8.1" cy="15.9" r="2"/><circle cx="15.9" cy="15.9" r="2"/>' +
    '<path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>' +
    '<rect x="10.8" y="10.8" width="2.4" height="2.4" rx="1" fill="currentColor"/>';

// the camera moves freely: arrows around the drone
export const FREE_CAMERA_ICON = icon(
    `${DRONE}<path d="M12 4V1M10.5 2.3 12 .9l1.5 1.4M12 20v3M10.5 21.7l1.5 1.4 1.5-1.4"/>` +
        '<path d="M4 12H1M2.3 10.5.9 12l1.4 1.5M20 12h3M21.7 10.5l1.4 1.5-1.4 1.5"/>',
    1.4,
);

// the camera follows the vehicle: the drone in a frame
export const FOLLOW_CAMERA_ICON = icon(
    `${DRONE}<path d="M2 6.5V2h4.5M17.5 2H22v4.5M22 17.5V22h-4.5M6.5 22H2v-4.5"/>`,
    1.5,
);

// a map with contour lines, as the bottom is drawn
export const CONTOUR_LINES_ICON = icon(
    '<path d="M3 3h18v18H3Z"/><path d="M3 15c4 0 5-3 5-6s2-4 2-6"/>' +
        '<path d="M9 21c0-4 3-5 4-8s4-3 8-3"/><path d="M15 21c0-2 2-4 6-4"/>',
    1.7,
);
