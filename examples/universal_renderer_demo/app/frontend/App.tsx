import { Helmet } from "@dr.pogodin/react-helmet";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Route, Routes } from "react-router";
import { styled } from "styled-components";

type Message = { text: string; rendered_at: string };

export default function App() {
  return (
    <Card>
      <nav>
        <Link to="/">Home</Link> <Link to="/about">About</Link>
      </nav>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
      </Routes>
    </Card>
  );
}

function Home() {
  const [count, setCount] = useState(0);
  const { data } = useQuery<Message>({
    queryKey: ["message"],
    queryFn: () => fetch("/api/message").then((response) => response.json()),
    staleTime: Infinity,
  });

  return (
    <>
      <Helmet>
        <title>Home | UniversalRenderer demo</title>
        <meta name="description" content="A React page rendered by Rails." />
      </Helmet>
      <h1>{data ? data.text : "Loading..."}</h1>
      <p>Data from {data?.rendered_at}</p>
      <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>
    </>
  );
}

function About() {
  return (
    <>
      <Helmet>
        <title>About | UniversalRenderer demo</title>
      </Helmet>
      <h1>About</h1>
      <p>React Router renders this route on the server and in the browser.</p>
    </>
  );
}

const Card = styled.main`
  font-family: sans-serif;
  max-width: 40rem;
  margin: 2rem auto;
  padding: 2rem;
  border: 1px solid #ddd;
  border-radius: 12px;
`;
