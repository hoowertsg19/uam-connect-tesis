import 'package:flutter_riverpod/flutter_riverpod.dart';

class CompanyRegistrationState {
  final bool consentAccepted;
  final String consentVersion;
  final String companyName;
  final String nif;
  final String sector;
  final String description;
  final String contactName;
  final String corporateEmail;
  final String contactPhone;
  final String recruiterAcademicLevel;
  final String recruiterJobTitle;
  final String corporatePhone;
  final String phoneExtension;
  final String location;
  final String officeAddress;

  const CompanyRegistrationState({
    this.companyName = '',
    this.consentAccepted = false,
    this.consentVersion = '',
    this.nif = '',
    this.sector = '',
    this.description = '',
    this.contactName = '',
    this.corporateEmail = '',
    this.contactPhone = '',
    this.recruiterAcademicLevel = '',
    this.recruiterJobTitle = '',
    this.corporatePhone = '',
    this.phoneExtension = '',
    this.location = '',
    this.officeAddress = '',
  });

  CompanyRegistrationState copyWith({
    bool? consentAccepted,
    String? consentVersion,
    String? companyName,
    String? nif,
    String? sector,
    String? description,
    String? contactName,
    String? corporateEmail,
    String? contactPhone,
    String? recruiterAcademicLevel,
    String? recruiterJobTitle,
    String? corporatePhone,
    String? phoneExtension,
    String? location,
    String? officeAddress,
  }) {
    return CompanyRegistrationState(
      companyName: companyName ?? this.companyName,
      consentAccepted: consentAccepted ?? this.consentAccepted,
      consentVersion: consentVersion ?? this.consentVersion,
      nif: nif ?? this.nif,
      sector: sector ?? this.sector,
      description: description ?? this.description,
      contactName: contactName ?? this.contactName,
      corporateEmail: corporateEmail ?? this.corporateEmail,
      contactPhone: contactPhone ?? this.contactPhone,
      recruiterAcademicLevel:
          recruiterAcademicLevel ?? this.recruiterAcademicLevel,
      recruiterJobTitle: recruiterJobTitle ?? this.recruiterJobTitle,
      corporatePhone: corporatePhone ?? this.corporatePhone,
      phoneExtension: phoneExtension ?? this.phoneExtension,
      location: location ?? this.location,
      officeAddress: officeAddress ?? this.officeAddress,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'companyName': companyName,
      'consentAccepted': consentAccepted,
      'consentVersion': consentVersion,
      'nif': nif,
      'sector': sector,
      'description': description,
      'contactName': contactName,
      'corporateEmail': corporateEmail,
      'contactPhone': contactPhone,
      'recruiterAcademicLevel': recruiterAcademicLevel,
      'recruiterJobTitle': recruiterJobTitle,
      'corporatePhone': corporatePhone,
      'phoneExtension': phoneExtension,
      'location': location,
      'officeAddress': officeAddress,
    };
  }
}

class CompanyRegistrationNotifier extends Notifier<CompanyRegistrationState> {
  @override
  CompanyRegistrationState build() {
    return const CompanyRegistrationState();
  }

  void updateStep1({
    required String companyName,
    required String nif,
    required String sector,
    required String description,
  }) {
    state = state.copyWith(
      companyName: companyName,
      nif: nif,
      sector: sector,
      description: description,
    );
  }

  void updateStep2({
    bool consentAccepted = false,
    String consentVersion = '',
    required String contactName,
    required String corporateEmail,
    required String contactPhone,
    required String recruiterAcademicLevel,
    required String recruiterJobTitle,
    required String corporatePhone,
    String phoneExtension = '',
    required String location,
    required String officeAddress,
  }) {
    state = state.copyWith(
      consentAccepted: consentAccepted,
      consentVersion: consentVersion,
      contactName: contactName,
      corporateEmail: corporateEmail,
      contactPhone: contactPhone,
      recruiterAcademicLevel: recruiterAcademicLevel,
      recruiterJobTitle: recruiterJobTitle,
      corporatePhone: corporatePhone,
      phoneExtension: phoneExtension,
      location: location,
      officeAddress: officeAddress,
    );
  }
}

final companyRegistrationProvider =
    NotifierProvider<CompanyRegistrationNotifier, CompanyRegistrationState>(
      () => CompanyRegistrationNotifier(),
    );
