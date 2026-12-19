type PlaceholderProps = {
  title: string;
  description: string;
};

export default function Placeholder({ title, description }: PlaceholderProps) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p className="muted">{description}</p>
    </section>
  );
}
