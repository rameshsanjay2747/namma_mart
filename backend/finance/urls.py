from django.urls import path
from .views import Entries, Summary

urlpatterns = [path("summary/", Summary.as_view()), path("entries/", Entries.as_view()), path("entries/<int:pk>/", Entries.as_view())]
