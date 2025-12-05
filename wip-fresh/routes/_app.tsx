import { type PageProps } from "$fresh/server.ts";
export default function App({ Component }: PageProps) {
  return (
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>WIP Tracker</title>
        {/* Preconnect to CDNs for faster loading */}
        <link rel="preconnect" href="https://unpkg.com" />
        <link rel="preconnect" href="https://cdnjs.cloudflare.com" />
        <link rel="preconnect" href="https://esm.sh" />
        {/* Critical CSS first */}
        <link rel="stylesheet" href="/styles.css" />
        {/* Tabulator Simple Theme - preload for faster rendering */}
        <link rel="preload" href="https://unpkg.com/tabulator-tables@5.5.0/dist/css/tabulator_simple.min.css" as="style" />
        <link rel="stylesheet" href="https://unpkg.com/tabulator-tables@5.5.0/dist/css/tabulator_simple.min.css" />
        {/* Font Awesome */}
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" />
        {/* Heavy libraries (OpenCV.js, jscanify) are loaded on-demand when scanning feature is used */}
      </head>
      <body>
        <Component />
      </body>
    </html>
  );
}
