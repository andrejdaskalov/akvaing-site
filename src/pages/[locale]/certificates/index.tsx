import { LOCALES } from '@/i18n/locales'
import LightGallery from 'lightgallery/react';

// import styles
import 'lightgallery/css/lightgallery.css';
import 'lightgallery/css/lg-zoom.css';
import 'lightgallery/css/lg-thumbnail.css';

import lgThumbnail from 'lightgallery/plugins/thumbnail';
import lgZoom from 'lightgallery/plugins/zoom';
import Intl from '../../../i18n/intl'
import Repository from '@/repository/content_repo'
import Head from 'next/head';

export async function getStaticPaths() {
    const locales = [...LOCALES]
    const paths = locales.map((locale) => ({ params: { locale: locale } }))
    return { paths, fallback: false }
}

export async function getStaticProps({ params }: { params: { locale: string } }) {
    const locale = params.locale
    const certificates = await new Repository().getCertificates()
    return { props: { locale: locale, certificates: certificates } }
}

export default function Certificates(props: { locale: string, certificates: string[] }) {
    const translation = new Intl();
    const t = (key: string) => translation.getTranslation(props.locale ? props.locale : 'mk', key);
    const certificates = props.certificates;
    return (
        <>
            <Head>
                <title>{t("company-name") + " - " + t("certificates.title")}</title>
                <meta name="google-site-verification" content="oadKBr5R6v8YjRhVmkphhjfjfJ5nz3tSBD4shhfNNoc" />
            </Head>
            <main className='p-3'>
                <h1 className="fw-bold mb-5">{t("certificates.title")}</h1>
                <div className='container flex-row flex-wrap justify-content-start'>
                    <LightGallery
                        speed={500}
                        plugins={[lgThumbnail, lgZoom]}
                        download={false}
                    >
                        {certificates.length > 0 ?
                            certificates.map((url, index) => (
                                <a key={url} href={url} style={{ width: "250px", height: "400px", objectFit: "contain" }} className='me-3'>
                                    <img src={url} className='img-fluid mb-2 ' alt="" style={{ width: "250px", height: "400px", }} />
                                </a>
                            ))
                            : null
                        }
                    </LightGallery>
                </div>
            </main>
        </>
    )
}