import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

// El texto de empresas se interpreta como Markdown; nunca se habilita HTML del contenido.
export function VacancyRichText({
  text,
  empty = "La empresa todavía no ha añadido esta información.",
}: {
  text?: string | null;
  empty?: string;
}) {
  if (!text?.trim()) return <p className="vacancy-content-empty">{empty}</p>;
  return (
    <div className="vacancy-rich-text">
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        disallowedElements={["img"]}
        components={{
          h1: ({ children }) => <h3>{children}</h3>,
          h2: ({ children }) => <h3>{children}</h3>,
          a: ({ href, children }) =>
            href ? (
              <a
                href={href}
                {...(/^https?:\/\//i.test(href)
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          table: ({ children }) => (
            <div
              className="vacancy-table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Tabla de la oferta"
            >
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
