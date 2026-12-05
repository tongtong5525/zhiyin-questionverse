import { notFound } from "next/navigation";
import { TopicWorldExperience } from "@/app/components/topic-world-experience";
import { getTopic, topics } from "@/lib/topic-data";

export function generateStaticParams() {
  return topics.map((topic) => ({ slug: topic.slug }));
}

export default async function TopicPage(
  props: PageProps<"/topic/[slug]">,
) {
  const { slug } = await props.params;
  const topic = getTopic(slug);

  if (!topic) {
    notFound();
  }

  return <TopicWorldExperience topic={topic} />;
}
