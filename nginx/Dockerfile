FROM nginx:1.27-alpine

# Supprimer la config par defaut
RUN rm /etc/nginx/conf.d/default.conf

# Copier notre config
COPY nginx.conf /etc/nginx/nginx.conf
COPY conf.d/app.conf /etc/nginx/conf.d/app.conf

# Creer le dossier SSL (les certs seront montes via volume)
RUN mkdir -p /etc/nginx/ssl /var/www/certbot

# Tester la config au build (echoue si erreur de syntaxe)
RUN nginx -t

EXPOSE 80 443

CMD ["nginx", "-g", "daemon off;"]
