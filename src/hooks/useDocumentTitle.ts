import { useEffect } from "react";

/** Título de la pestaña del navegador para la página actual. */
const useDocumentTitle = (titulo: string) => {
  useEffect(() => {
    document.title = titulo;
  }, [titulo]);
};

export default useDocumentTitle;
