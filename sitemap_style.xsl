<?xml version="1.0" encoding="UTF-8"?>
<!-- Upstream revision 606f4b28aef052e8a716fe947c0166913731e339. The skin and theme follow zola.toml. -->
<xsl:stylesheet version="2.0"
        xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
        xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9"
        exclude-result-prefixes="sitemap">
    <xsl:output method="html" encoding="UTF-8" indent="yes" />

    <!-- The base URL is assumed to be the first URL in the sitemap. -->
    <xsl:variable name="baseUrl" select="(sitemap:urlset/sitemap:url)[1]/sitemap:loc"/>
    <xsl:variable name="baseUrlWithoutProtocol" select="substring-after($baseUrl, '://')"/>
    <xsl:variable name="clean_base_url" select="substring-before($baseUrlWithoutProtocol, '/')"/>

    <xsl:template match="/sitemap:urlset">
        <html lang="en" data-theme="dark">
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>Sitemap • <xsl:value-of select="$clean_base_url"/></title>
                <link rel="stylesheet" href="{$baseUrl}main.css"/>
                <link rel="stylesheet" href="{$baseUrl}skins/pastel_ocean.css"/>
                <link rel="stylesheet" href="{$baseUrl}style.css"/>
                <script src="{$baseUrl}js/sortTable.min.js" defer="defer"></script>
            </head>
            <body dir="auto">
                <div class="content">
                    <main>
                        <h1>Sitemap of <xsl:value-of select="$clean_base_url"/></h1>
                        <p><xsl:value-of select="count(sitemap:url)"/> pages</p>
                        <table id="sitemapTable" class="sitemap-table" aria-label="Pages on the site and their last modification dates">
                            <thead>
                                <tr>
                                    <th><span class="columntitle">Path</span></th>
                                    <th><span class="columntitle">Updated</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                <xsl:for-each select="sitemap:url">
                                    <tr>
                                        <td>
                                            <a href="{sitemap:loc}">/<xsl:call-template name="path">
                                                <xsl:with-param name="rest" select="substring-after(sitemap:loc, $baseUrl)"/>
                                            </xsl:call-template></a>
                                        </td>
                                        <td style="white-space: nowrap">
                                            <xsl:value-of select="sitemap:lastmod"/>
                                        </td>
                                    </tr>
                                </xsl:for-each>
                            </tbody>
                        </table>
                    </main>
                </div>
            </body>
        </html>
    </xsl:template>

    <!-- A path may wrap only after a slash (or at a hyphen), never inside a
         word, so the table fits narrow windows. -->
    <xsl:template name="path">
        <xsl:param name="rest"/>
        <xsl:choose>
            <xsl:when test="contains($rest, '/')">
                <xsl:value-of select="substring-before($rest, '/')"/>
                <xsl:text>/</xsl:text>
                <wbr/>
                <xsl:call-template name="path">
                    <xsl:with-param name="rest" select="substring-after($rest, '/')"/>
                </xsl:call-template>
            </xsl:when>
            <xsl:otherwise>
                <xsl:value-of select="$rest"/>
            </xsl:otherwise>
        </xsl:choose>
    </xsl:template>
</xsl:stylesheet>
