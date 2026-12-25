import { Head, Html, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <meta name="theme-color" content="#009270" />
        <meta
          name="description"
          content="Krikbuzz Live — Real-time cricket scores, ball-by-ball feed, over predictions, fan chat, and match Q&A."
        />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
