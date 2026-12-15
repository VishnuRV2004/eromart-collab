# Tables workspace

The Tables workspace uses the supplied `Eromart_Tables_Final_Compact.html` as its visual reference. Its styles are isolated in a shadow root so the existing sidebar and other workspaces retain their styles. Start the app with `npm start` and open `http://127.0.0.1:4173/#tables`.

The table grid, list, floor plan, metrics, section tabs, status filter and search use the register's current orders. Table configuration, section names, reservations, seating, service details and floor positions persist in the existing register record. Kitchen tickets, transferred and merged orders, and settled bills share the existing billing, receipt and stock logic. Equal-share splitting remains a calculation preview, as in the reference; billing also supports the register's existing tender-splitting flow.

Browser validation covered section and table creation, editing and deletion; reservation creation, editing, cancellation and seating; cleaning and disabled states; guest limits; menu search and quantities; incremental KOTs; service details; bill request and resume; transfers; merging; settlement; empty-order cancellation; opening billing; all three views; floor dragging and arrow-key movement; all filters; modal cancellation and Escape; and reload persistence.

All three views were checked at 1920, 1440, 1280, 1024, 834, 768, 600, 430, 390, 360 and 320 pixels. No page overflow or JavaScript errors occurred. List and narrow floor-plan views scroll within their own workspace. Mobile drawers and forms remain within the viewport.

Computed desktop styles match the reference for heading and metric typography, card spacing and corners, and primary button typography, spacing and colors. The service worker includes the new modules; an offline reload displayed all 12 initial tables.

`npm test`: 31 passing tests, including six Tables integration tests covering configuration guards, reservations, transfer links, preparation costs after merging, refunds, receipt totals, cleaning states and payment locks.

[Desktop preview](tables-preview.png) · [Mobile preview](tables-mobile-preview.png)
